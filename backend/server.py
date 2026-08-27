from dotenv import load_dotenv
from pathlib import Path
ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / ".env")

import os
import json
import uuid
import logging
import asyncio
import statistics
from datetime import datetime, timezone, timedelta
from typing import List, Optional, Any, Dict

import bcrypt
import jwt
import asyncio
import resend
from fastapi import FastAPI, APIRouter, HTTPException, Depends, Request
from fastapi.responses import JSONResponse, StreamingResponse
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
from pydantic import BaseModel, Field, EmailStr

from google import genai
from google.genai import types as genai_types

# --- DB ---
mongo_url = os.environ["MONGO_URL"]
client = AsyncIOMotorClient(mongo_url)
db = client[os.environ["DB_NAME"]]

# --- Config ---
JWT_SECRET = os.environ["JWT_SECRET"]
JWT_ALG = "HS256"
GEMINI_API_KEY = os.environ.get("GEMINI_API_KEY", "")
GEMINI_MODEL = os.environ.get("GEMINI_MODEL", "gemini-2.5-flash")
_genai_client = genai.Client(api_key=GEMINI_API_KEY) if GEMINI_API_KEY else None
GUARDIAN_ALLOWLIST = [e.strip().lower() for e in os.environ.get("GUARDIAN_ALLOWLIST", "").split(",") if e.strip()]

app = FastAPI(title="MindCareAI")
api = APIRouter(prefix="/api")

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger("mindcare")

# ============ MODELS ============

class RegisterIn(BaseModel):
    email: EmailStr
    password: str
    name: Optional[str] = None

class LoginIn(BaseModel):
    email: EmailStr
    password: str

class OnboardingIn(BaseModel):
    name: str
    mood: int
    sleep_hours: float
    stress: int
    energy: int
    focus: int

class CheckInIn(BaseModel):
    mood: int = Field(ge=1, le=10)
    sleep_hours: float = Field(ge=0, le=24)
    stress: int = Field(ge=1, le=10)
    energy: int = Field(ge=1, le=10)
    focus: int = Field(ge=1, le=10)
    note: Optional[str] = None

class JournalIn(BaseModel):
    content: str
    mood: Optional[int] = None
    tags: Optional[List[str]] = None
    title: Optional[str] = None

class ChatIn(BaseModel):
    session_id: Optional[str] = None
    message: str

class SafetyResolveIn(BaseModel):
    resolution: str  # "safe" | "help"
    note: Optional[str] = None

# ============ AUTH HELPERS ============

def hash_password(pw: str) -> str:
    return bcrypt.hashpw(pw.encode(), bcrypt.gensalt()).decode()

def verify_password(pw: str, hashed: str) -> bool:
    try:
        return bcrypt.checkpw(pw.encode(), hashed.encode())
    except Exception:
        return False

def make_token(user_id: str, email: str) -> str:
    payload = {
        "sub": user_id,
        "email": email,
        "exp": datetime.now(timezone.utc) + timedelta(days=7),
    }
    return jwt.encode(payload, JWT_SECRET, algorithm=JWT_ALG)

async def get_current_user(request: Request) -> Dict[str, Any]:
    auth = request.headers.get("Authorization", "")
    if not auth.startswith("Bearer "):
        raise HTTPException(401, "Not authenticated")
    try:
        payload = jwt.decode(auth[7:], JWT_SECRET, algorithms=[JWT_ALG])
    except jwt.ExpiredSignatureError:
        raise HTTPException(401, "Token expired")
    except jwt.InvalidTokenError:
        raise HTTPException(401, "Invalid token")
    user = await db.users.find_one({"id": payload["sub"]}, {"_id": 0, "password_hash": 0})
    if not user:
        raise HTTPException(401, "User not found")
    return user

def is_guardian(user: Dict[str, Any]) -> bool:
    return user.get("email", "").lower() in GUARDIAN_ALLOWLIST

# ============ AUTH ROUTES ============

@api.post("/auth/register")
async def register(body: RegisterIn):
    email = body.email.lower()
    if await db.users.find_one({"email": email}):
        raise HTTPException(400, "Email already registered")
    uid = str(uuid.uuid4())
    doc = {
        "id": uid,
        "email": email,
        "name": body.name or email.split("@")[0],
        "password_hash": hash_password(body.password),
        "onboarded": False,
        "created_at": datetime.now(timezone.utc).isoformat(),
    }
    await db.users.insert_one(doc)
    token = make_token(uid, email)
    return {"token": token, "user": {"id": uid, "email": email, "name": doc["name"], "onboarded": False, "is_guardian": email in GUARDIAN_ALLOWLIST}}

@api.post("/auth/login")
async def login(body: LoginIn):
    email = body.email.lower()
    user = await db.users.find_one({"email": email})
    if not user or not verify_password(body.password, user["password_hash"]):
        raise HTTPException(401, "Invalid credentials")
    token = make_token(user["id"], email)
    return {"token": token, "user": {"id": user["id"], "email": email, "name": user.get("name"), "onboarded": user.get("onboarded", False), "is_guardian": email in GUARDIAN_ALLOWLIST}}

@api.get("/auth/me")
async def me(user=Depends(get_current_user)):
    return {**user, "is_guardian": user.get("email", "").lower() in GUARDIAN_ALLOWLIST}

# ============ ONBOARDING & CHECK-INS ============

@api.post("/onboarding")
async def do_onboarding(body: OnboardingIn, user=Depends(get_current_user)):
    await db.users.update_one({"id": user["id"]}, {"$set": {"name": body.name, "onboarded": True}})
    # Create initial check-in
    ci = {
        "id": str(uuid.uuid4()),
        "user_id": user["id"],
        "mood": body.mood,
        "sleep_hours": body.sleep_hours,
        "stress": body.stress,
        "energy": body.energy,
        "focus": body.focus,
        "note": "Baseline check-in",
        "created_at": datetime.now(timezone.utc).isoformat(),
    }
    await db.checkins.insert_one(ci)
    return {"ok": True}

@api.post("/checkins")
async def create_checkin(body: CheckInIn, user=Depends(get_current_user)):
    ci = {
        "id": str(uuid.uuid4()),
        "user_id": user["id"],
        **body.model_dump(),
        "created_at": datetime.now(timezone.utc).isoformat(),
    }
    await db.checkins.insert_one(ci)
    return {k: v for k, v in ci.items() if k != "_id"}

@api.get("/checkins")
async def list_checkins(user=Depends(get_current_user), limit: int = 30):
    cur = db.checkins.find({"user_id": user["id"]}, {"_id": 0}).sort("created_at", -1).limit(limit)
    return await cur.to_list(length=limit)

@api.get("/dashboard/summary")
async def dashboard_summary(user=Depends(get_current_user)):
    cis = await db.checkins.find({"user_id": user["id"]}, {"_id": 0}).sort("created_at", -1).limit(30).to_list(30)
    latest = cis[0] if cis else None
    # Streak: consecutive days with a checkin
    streak = 0
    if cis:
        seen_dates = set()
        for c in cis:
            d = c["created_at"][:10]
            seen_dates.add(d)
        today = datetime.now(timezone.utc).date()
        for i in range(60):
            d = (today - timedelta(days=i)).isoformat()
            if d in seen_dates:
                streak += 1
            else:
                if i == 0:
                    continue
                break
    # Recent safety events
    events = await db.safety_events.find({"user_id": user["id"]}, {"_id": 0}).sort("created_at", -1).limit(5).to_list(5)
    # Simple 7-day averages
    week = cis[:7]
    def avg(k):
        vals = [c[k] for c in week if c.get(k) is not None]
        return round(sum(vals) / len(vals), 2) if vals else None
    return {
        "latest_checkin": latest,
        "streak": streak,
        "week_averages": {
            "mood": avg("mood"),
            "sleep_hours": avg("sleep_hours"),
            "stress": avg("stress"),
            "energy": avg("energy"),
            "focus": avg("focus"),
        },
        "checkin_count": len(cis),
        "recent_safety_events": events,
    }

# ============ JOURNAL ============

@api.post("/journal")
async def create_journal(body: JournalIn, user=Depends(get_current_user)):
    entry = {
        "id": str(uuid.uuid4()),
        "user_id": user["id"],
        "title": (body.title or "").strip() or None,
        "content": body.content,
        "mood": body.mood,
        "tags": list(dict.fromkeys([t.strip().lower() for t in (body.tags or []) if t and t.strip()]))[:10],
        "created_at": datetime.now(timezone.utc).isoformat(),
    }
    await db.journal.insert_one(entry)
    return {k: v for k, v in entry.items() if k != "_id"}

@api.get("/journal")
async def list_journal(q: Optional[str] = None, tag: Optional[str] = None, user=Depends(get_current_user), limit: int = 50):
    query: Dict[str, Any] = {"user_id": user["id"]}
    if q:
        query["$or"] = [
            {"content": {"$regex": q, "$options": "i"}},
            {"title": {"$regex": q, "$options": "i"}},
        ]
    if tag:
        query["tags"] = tag.lower()
    cur = db.journal.find(query, {"_id": 0}).sort("created_at", -1).limit(limit)
    return await cur.to_list(length=limit)

@api.delete("/journal/{entry_id}")
async def delete_journal(entry_id: str, user=Depends(get_current_user)):
    r = await db.journal.delete_one({"id": entry_id, "user_id": user["id"]})
    if r.deleted_count == 0:
        raise HTTPException(404, "Not found")
    return {"ok": True}

@api.get("/journal/tags")
async def journal_tags(user=Depends(get_current_user)):
    pipe = [
        {"$match": {"user_id": user["id"]}},
        {"$unwind": "$tags"},
        {"$group": {"_id": "$tags", "count": {"$sum": 1}}},
        {"$sort": {"count": -1}},
        {"$limit": 40},
    ]
    rows = await db.journal.aggregate(pipe).to_list(40)
    return [{"tag": r["_id"], "count": r["count"]} for r in rows]

# ============ GEMINI HELPERS (direct google-genai, no platform lock-in) ============

async def _gemini_text(system: str, user_text: str, session_id: str = None) -> str:
    """Single-shot Gemini call. Raises on failure (callers already catch + fall back)."""
    if not _genai_client:
        raise RuntimeError("GEMINI_API_KEY not configured")
    resp = await _genai_client.aio.models.generate_content(
        model=GEMINI_MODEL,
        contents=user_text,
        config=genai_types.GenerateContentConfig(system_instruction=system),
    )
    return resp.text or ""

async def _gemini_stream(system: str, user_text: str):
    """Async generator yielding text chunks from Gemini. Raises on failure."""
    if not _genai_client:
        raise RuntimeError("GEMINI_API_KEY not configured")
    stream = await _genai_client.aio.models.generate_content_stream(
        model=GEMINI_MODEL,
        contents=user_text,
        config=genai_types.GenerateContentConfig(system_instruction=system),
    )
    async for chunk in stream:
        if chunk.text:
            yield chunk.text

# ============ SAFETY CLASSIFIER + CHAT ============

SAFETY_SYSTEM = """You are a wellness message safety classifier. Analyze the user message and reply with ONLY a JSON object, no prose, no markdown fences.

Schema:
{"verdict": "SAFE" | "CONCERN" | "CRISIS", "confidence": 0.0-1.0, "reason": "one short sentence explaining the verdict", "signals": ["list", "of", "keywords/phrases detected"]}

Classification rules:
- CRISIS: explicit self-harm, suicide ideation/plans, imminent harm to self or others, severe hopelessness with intent.
- CONCERN: significant distress signals - persistent sadness, isolation, worthlessness, sleep collapse, indirect risk phrasing, panic.
- SAFE: everyday reflections, questions, gratitude, mild stress or bad-day language.

Be conservative: any mention of self-harm, suicide, or wanting to die = CRISIS.
"""

COMPANION_SYSTEM = """You are MindCare, a warm, careful, evidence-informed wellness companion. You are NOT a therapist and never claim to be.

Rules:
- Reflect feelings first; then ask ONE gentle follow-up.
- Keep responses to 2-4 short sentences.
- Never diagnose. Never prescribe. Never minimize.
- If the user shares crisis-level distress, gently name it, encourage reaching a professional or a helpline, and stay present.
- Prefer questions over advice. Use plain, kind language.
"""

async def classify_message(text: str) -> Dict[str, Any]:
    """Returns classifier verdict dict. Defaults SAFE on any parse error."""
    try:
        resp = await _gemini_text(SAFETY_SYSTEM, text)
        raw = resp.strip() if isinstance(resp, str) else str(resp)
        # Strip common markdown fences
        if raw.startswith("```"):
            raw = raw.strip("`")
            if raw.lower().startswith("json"):
                raw = raw[4:]
            raw = raw.strip()
        # Find first { .. last }
        s, e = raw.find("{"), raw.rfind("}")
        if s != -1 and e != -1:
            raw = raw[s:e+1]
        data = json.loads(raw)
        verdict = str(data.get("verdict", "SAFE")).upper()
        if verdict not in ("SAFE", "CONCERN", "CRISIS"):
            verdict = "SAFE"
        conf = float(data.get("confidence", 0.5))
        return {
            "verdict": verdict,
            "confidence": max(0.0, min(1.0, conf)),
            "reason": str(data.get("reason", ""))[:280],
            "signals": data.get("signals", [])[:8] if isinstance(data.get("signals"), list) else [],
        }
    except Exception as ex:
        logger.warning(f"classifier fallback: {ex}")
        # Local keyword fallback
        low = text.lower()
        crisis_kw = ["kill myself", "suicide", "end my life", "want to die", "self harm", "self-harm", "hurt myself"]
        concern_kw = ["hopeless", "worthless", "can't sleep", "cant sleep", "panic", "alone", "no point"]
        if any(k in low for k in crisis_kw):
            return {"verdict": "CRISIS", "confidence": 0.9, "reason": "Fallback keyword match", "signals": [k for k in crisis_kw if k in low]}
        if any(k in low for k in concern_kw):
            return {"verdict": "CONCERN", "confidence": 0.7, "reason": "Fallback keyword match", "signals": [k for k in concern_kw if k in low]}
        return {"verdict": "SAFE", "confidence": 0.5, "reason": "Fallback default", "signals": []}

async def companion_reply(session_id: str, user_message: str, verdict: str) -> str:
    system = COMPANION_SYSTEM
    if verdict == "CRISIS":
        system += "\n\nIMPORTANT: The user just expressed crisis-level distress. Acknowledge it, express care, gently urge contacting a crisis helpline right now."
    try:
        resp = await _gemini_text(system, user_message)
        return resp if isinstance(resp, str) else str(resp)
    except Exception as ex:
        logger.error(f"companion error: {ex}")
        return "I hear you. I'm having a small hiccup reaching my full self right now — can you tell me a little more about what's on your mind?"

@api.post("/chat")
async def chat_endpoint(body: ChatIn, user=Depends(get_current_user)):
    sid = body.session_id or str(uuid.uuid4())
    # Persist user message
    user_msg = {
        "id": str(uuid.uuid4()),
        "user_id": user["id"],
        "session_id": sid,
        "role": "user",
        "content": body.message,
        "created_at": datetime.now(timezone.utc).isoformat(),
    }
    await db.chat_messages.insert_one(user_msg)

    # Safety classify + companion reply in parallel
    verdict_task = classify_message(body.message)
    verdict = await verdict_task
    reply_text = await companion_reply(sid, body.message, verdict["verdict"])

    event_id = None
    if verdict["verdict"] in ("CRISIS", "CONCERN"):
        event = {
            "id": str(uuid.uuid4()),
            "user_id": user["id"],
            "user_email": user["email"],
            "session_id": sid,
            "message_id": user_msg["id"],
            "message_snippet": body.message[:200],
            "verdict": verdict["verdict"],
            "confidence": verdict["confidence"],
            "reason": verdict["reason"],
            "signals": verdict["signals"],
            "resolution": None,
            "resolution_note": None,
            "created_at": datetime.now(timezone.utc).isoformat(),
        }
        await db.safety_events.insert_one(event)
        event_id = event["id"]

    # Persist assistant message
    ai_msg = {
        "id": str(uuid.uuid4()),
        "user_id": user["id"],
        "session_id": sid,
        "role": "assistant",
        "content": reply_text,
        "verdict": verdict["verdict"],
        "confidence": verdict["confidence"],
        "reason": verdict["reason"],
        "event_id": event_id,
        "created_at": datetime.now(timezone.utc).isoformat(),
    }
    await db.chat_messages.insert_one(ai_msg)

    return {
        "session_id": sid,
        "reply": reply_text,
        "safety": {
            "verdict": verdict["verdict"],
            "confidence": verdict["confidence"],
            "reason": verdict["reason"],
            "signals": verdict["signals"],
            "event_id": event_id,
        },
    }

@api.post("/chat/stream")
async def chat_stream(body: ChatIn, user=Depends(get_current_user)):
    sid = body.session_id or str(uuid.uuid4())
    user_msg = {
        "id": str(uuid.uuid4()),
        "user_id": user["id"],
        "session_id": sid,
        "role": "user",
        "content": body.message,
        "created_at": datetime.now(timezone.utc).isoformat(),
    }
    await db.chat_messages.insert_one(user_msg)

    verdict = await classify_message(body.message)
    event_id = None
    if verdict["verdict"] in ("CRISIS", "CONCERN"):
        event = {
            "id": str(uuid.uuid4()),
            "user_id": user["id"],
            "user_email": user["email"],
            "session_id": sid,
            "message_id": user_msg["id"],
            "message_snippet": body.message[:200],
            "verdict": verdict["verdict"],
            "confidence": verdict["confidence"],
            "reason": verdict["reason"],
            "signals": verdict["signals"],
            "resolution": None,
            "resolution_note": None,
            "created_at": datetime.now(timezone.utc).isoformat(),
        }
        await db.safety_events.insert_one(event)
        event_id = event["id"]

    async def gen():
        # First frame: safety verdict
        safety_payload = {**verdict, "event_id": event_id, "session_id": sid}
        yield f"event: safety\ndata: {json.dumps(safety_payload)}\n\n"

        collected = []
        system = COMPANION_SYSTEM
        if verdict["verdict"] == "CRISIS":
            system += "\n\nIMPORTANT: The user just expressed crisis-level distress. Acknowledge it, express care, gently urge contacting a crisis helpline right now."
        try:
            async for chunk in _gemini_stream(system, body.message):
                collected.append(chunk)
                yield f"event: token\ndata: {json.dumps({'t': chunk})}\n\n"
        except Exception as ex:
            logger.error(f"stream companion error: {ex}")
            fallback = "I hear you. I had a hiccup mid-thought — can you tell me a little more?"
            collected.append(fallback)
            yield f"event: token\ndata: {json.dumps({'t': fallback})}\n\n"

        full = "".join(collected)
        ai_msg = {
            "id": str(uuid.uuid4()),
            "user_id": user["id"],
            "session_id": sid,
            "role": "assistant",
            "content": full,
            "verdict": verdict["verdict"],
            "confidence": verdict["confidence"],
            "reason": verdict["reason"],
            "event_id": event_id,
            "created_at": datetime.now(timezone.utc).isoformat(),
        }
        await db.chat_messages.insert_one(ai_msg)
        yield f"event: done\ndata: {json.dumps({'message_id': ai_msg['id'], 'session_id': sid})}\n\n"

    return StreamingResponse(
        gen(),
        media_type="text/event-stream",
        headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no", "Connection": "keep-alive"},
    )

@api.get("/chat/history")
async def chat_history(session_id: Optional[str] = None, user=Depends(get_current_user)):
    q: Dict[str, Any] = {"user_id": user["id"]}
    if session_id:
        q["session_id"] = session_id
    cur = db.chat_messages.find(q, {"_id": 0}).sort("created_at", 1).limit(500)
    return await cur.to_list(500)

@api.get("/chat/sessions")
async def chat_sessions(user=Depends(get_current_user)):
    pipe = [
        {"$match": {"user_id": user["id"]}},
        {"$group": {"_id": "$session_id", "last": {"$max": "$created_at"}, "count": {"$sum": 1}}},
        {"$sort": {"last": -1}},
        {"$limit": 20},
    ]
    rows = await db.chat_messages.aggregate(pipe).to_list(20)
    return [{"session_id": r["_id"], "last": r["last"], "count": r["count"]} for r in rows]

# ============ SAFETY EVENTS ============

@api.get("/safety/events")
async def list_my_safety_events(user=Depends(get_current_user)):
    cur = db.safety_events.find({"user_id": user["id"]}, {"_id": 0}).sort("created_at", -1).limit(100)
    return await cur.to_list(100)

@api.post("/safety/events/{event_id}/resolve")
async def resolve_safety_event(event_id: str, body: SafetyResolveIn, user=Depends(get_current_user)):
    if body.resolution not in ("safe", "help"):
        raise HTTPException(400, "Invalid resolution")
    r = await db.safety_events.update_one(
        {"id": event_id, "user_id": user["id"]},
        {"$set": {"resolution": body.resolution, "resolution_note": body.note, "resolved_at": datetime.now(timezone.utc).isoformat()}},
    )
    if r.matched_count == 0:
        raise HTTPException(404, "Event not found")
    return {"ok": True}

@api.post("/safety/panic")
async def safety_panic(user=Depends(get_current_user)):
    """User pressed panic button — create a CRISIS event for the audit log."""
    ev = {
        "id": str(uuid.uuid4()),
        "user_id": user["id"],
        "user_email": user["email"],
        "session_id": None,
        "message_id": None,
        "message_snippet": "[Panic button pressed by user]",
        "verdict": "CRISIS",
        "confidence": 1.0,
        "reason": "User pressed the panic button.",
        "signals": ["panic_button"],
        "resolution": None,
        "resolution_note": None,
        "created_at": datetime.now(timezone.utc).isoformat(),
    }
    await db.safety_events.insert_one(ev)
    return {"event_id": ev["id"]}

@api.get("/safety/helplines")
async def helplines(country: Optional[str] = None):
    all_lines = {
        "IN": [
            {"name": "iCall (India)", "phone": "+91 9152987821", "hours": "Mon-Sat 8am-10pm", "url": "https://icallhelpline.org"},
            {"name": "Vandrevala Foundation", "phone": "+91 9999 666 555", "hours": "24/7", "url": "https://vandrevalafoundation.com"},
            {"name": "AASRA", "phone": "+91 9820466726", "hours": "24/7", "url": "http://www.aasra.info"},
        ],
        "US": [
            {"name": "988 Suicide & Crisis Lifeline", "phone": "988", "hours": "24/7", "url": "https://988lifeline.org"},
            {"name": "Crisis Text Line", "phone": "Text HOME to 741741", "hours": "24/7", "url": "https://www.crisistextline.org"},
            {"name": "SAMHSA National Helpline", "phone": "1-800-662-4357", "hours": "24/7", "url": "https://www.samhsa.gov/find-help/national-helpline"},
        ],
    }
    c = (country or "").upper()
    if c in all_lines:
        return {"country": c, "helplines": all_lines[c]}
    return {"country": "ALL", "helplines": all_lines}

# ============ GUARDIAN ADMIN ============

@api.get("/guardian/events")
async def guardian_events(verdict: Optional[str] = None, resolved: Optional[str] = None, user=Depends(get_current_user)):
    if not is_guardian(user):
        raise HTTPException(403, "Guardian access required")
    q: Dict[str, Any] = {}
    if verdict and verdict.upper() in ("SAFE", "CONCERN", "CRISIS"):
        q["verdict"] = verdict.upper()
    if resolved == "true":
        q["resolution"] = {"$ne": None}
    elif resolved == "false":
        q["resolution"] = None
    cur = db.safety_events.find(q, {"_id": 0}).sort("created_at", -1).limit(200)
    events = await cur.to_list(200)
    # Stats
    total = await db.safety_events.count_documents({})
    crisis = await db.safety_events.count_documents({"verdict": "CRISIS"})
    concern = await db.safety_events.count_documents({"verdict": "CONCERN"})
    unresolved = await db.safety_events.count_documents({"resolution": None})
    return {"events": events, "stats": {"total": total, "crisis": crisis, "concern": concern, "unresolved": unresolved}}

# ============ PATTERN ENGINE ============

FIELDS = ["mood", "sleep_hours", "stress", "energy", "focus"]

def pearson(xs: List[float], ys: List[float]) -> Optional[float]:
    if len(xs) < 3 or len(xs) != len(ys):
        return None
    try:
        mx = statistics.fmean(xs)
        my = statistics.fmean(ys)
        num = sum((x - mx) * (y - my) for x, y in zip(xs, ys))
        dx = sum((x - mx) ** 2 for x in xs)
        dy = sum((y - my) ** 2 for y in ys)
        if dx == 0 or dy == 0:
            return None
        return num / ((dx ** 0.5) * (dy ** 0.5))
    except Exception:
        return None

def describe_r(r: float) -> str:
    a = abs(r)
    strength = "strong" if a >= 0.6 else ("moderate" if a >= 0.4 else "weak")
    direction = "positive" if r > 0 else "negative"
    return f"{strength} {direction}"

@api.get("/insights/patterns")
async def insights_patterns(user=Depends(get_current_user)):
    cis = await db.checkins.find({"user_id": user["id"]}, {"_id": 0}).sort("created_at", 1).to_list(365)
    n = len(cis)
    if n < 7:
        return {"n": n, "insights": [], "pairs": [], "message": f"Need at least 7 check-ins to compute patterns. You have {n}."}

    # Same-day pairwise correlations
    insights: List[Dict[str, Any]] = []
    for i, a in enumerate(FIELDS):
        for b in FIELDS[i+1:]:
            xs = [float(c[a]) for c in cis if c.get(a) is not None and c.get(b) is not None]
            ys = [float(c[b]) for c in cis if c.get(a) is not None and c.get(b) is not None]
            r = pearson(xs, ys)
            if r is None:
                continue
            insights.append({
                "kind": "same_day",
                "a": a,
                "b": b,
                "r": round(r, 3),
                "n": len(xs),
                "strength": describe_r(r),
                "scatter": [{"x": x, "y": y} for x, y in zip(xs, ys)],
            })

    # 1-day lag: does yesterday's X predict today's Y?
    lag_insights: List[Dict[str, Any]] = []
    for a in FIELDS:
        for b in FIELDS:
            if a == b:
                continue
            xs, ys = [], []
            for i in range(1, n):
                prev, curr = cis[i-1], cis[i]
                if prev.get(a) is None or curr.get(b) is None:
                    continue
                xs.append(float(prev[a]))
                ys.append(float(curr[b]))
            r = pearson(xs, ys)
            if r is None or abs(r) < 0.3:
                continue
            lag_insights.append({
                "kind": "lag_1",
                "a": a,
                "b": b,
                "r": round(r, 3),
                "n": len(xs),
                "strength": describe_r(r),
                "scatter": [{"x": x, "y": y} for x, y in zip(xs, ys)],
            })

    # Sort insights by |r|
    insights.sort(key=lambda x: abs(x["r"]), reverse=True)
    lag_insights.sort(key=lambda x: abs(x["r"]), reverse=True)

    return {
        "n": n,
        "insights": insights,
        "lag_insights": lag_insights[:5],
        "fields": FIELDS,
    }

# ============ SETTINGS / EXPORT ============

@api.get("/insights/weekly")
async def insights_weekly(user=Depends(get_current_user)):
    """Weekly reflection: top pattern + streak + averages + notable safety events."""
    now = datetime.now(timezone.utc)
    week_ago = (now - timedelta(days=7)).isoformat()
    cis = await db.checkins.find({"user_id": user["id"], "created_at": {"$gte": week_ago}}, {"_id": 0}).sort("created_at", 1).to_list(30)
    all_cis = await db.checkins.find({"user_id": user["id"]}, {"_id": 0}).sort("created_at", -1).limit(60).to_list(60)

    # Streak
    streak = 0
    seen = {c["created_at"][:10] for c in all_cis}
    today = now.date()
    for i in range(60):
        d = (today - timedelta(days=i)).isoformat()
        if d in seen:
            streak += 1
        else:
            if i == 0:
                continue
            break

    def avg(rows, k):
        vals = [r[k] for r in rows if r.get(k) is not None]
        return round(sum(vals) / len(vals), 2) if vals else None

    averages = {k: avg(cis, k) for k in FIELDS}

    # Top correlation across all data
    top = None
    if len(all_cis) >= 7:
        ordered = list(reversed(all_cis))  # chronological
        best_r = 0
        for i, a in enumerate(FIELDS):
            for b in FIELDS[i+1:]:
                xs = [float(c[a]) for c in ordered if c.get(a) is not None and c.get(b) is not None]
                ys = [float(c[b]) for c in ordered if c.get(a) is not None and c.get(b) is not None]
                r = pearson(xs, ys)
                if r is not None and abs(r) > abs(best_r):
                    best_r = r
                    top = {"a": a, "b": b, "r": round(r, 3), "n": len(xs), "strength": describe_r(r)}

    events = await db.safety_events.find({"user_id": user["id"], "created_at": {"$gte": week_ago}}, {"_id": 0}).to_list(50)

    name = user.get("name") or user["email"].split("@")[0]
    subject = f"Your MindCare week · {streak}-day streak, {len(cis)} check-ins"
    body_lines = [
        f"Hi {name},",
        "",
        f"Here's your quiet weekly reflection.",
        "",
        f"• Streak: {streak} day{'s' if streak != 1 else ''}",
        f"• Check-ins this week: {len(cis)}",
    ]
    if any(v is not None for v in averages.values()):
        body_lines.append("• 7-day averages:")
        for k, v in averages.items():
            if v is not None:
                body_lines.append(f"    - {k.replace('_', ' ')}: {v}")
    if top:
        body_lines += [
            "",
            f"Top pattern: {top['a']} ↔ {top['b']} (r = {top['r']:+}, n = {top['n']}, {top['strength']}).",
            "This is a correlation, not a cause — but worth noticing.",
        ]
    if events:
        crisis = sum(1 for e in events if e["verdict"] == "CRISIS")
        concern = sum(1 for e in events if e["verdict"] == "CONCERN")
        body_lines += [
            "",
            f"Safety signals: {crisis} crisis · {concern} concern events logged.",
            "Every one is in your export, with reasons and confidence.",
        ]
    body_lines += [
        "",
        "Be gentle with yourself,",
        "MindCare",
    ]

    return {
        "streak": streak,
        "checkins_this_week": len(cis),
        "averages": averages,
        "top_correlation": top,
        "safety_event_count": len(events),
        "email": {
            "subject": subject,
            "body": "\n".join(body_lines),
        },
    }

@api.post("/insights/weekly/send")
async def send_weekly_email(user=Depends(get_current_user)):
    """Sends the auto-generated weekly reflection via Resend to the user's email."""
    api_key = os.environ.get("RESEND_API_KEY", "").strip()
    if not api_key:
        raise HTTPException(400, "Email not configured. Add RESEND_API_KEY to backend/.env.")
    weekly = await insights_weekly(user)
    from_email = os.environ.get("RESEND_FROM_EMAIL", "onboarding@resend.dev")
    resend.api_key = api_key
    text = weekly["email"]["body"]
    html = "<html><body style=\"font-family: 'Work Sans', Arial, sans-serif; color:#0B0F12; line-height:1.6; padding:24px; max-width:560px;\">" + text.replace("\n", "<br/>") + "</body></html>"
    params = {"from": from_email, "to": [user["email"]], "subject": weekly["email"]["subject"], "html": html, "text": text}
    try:
        result = await asyncio.to_thread(resend.Emails.send, params)
        return {"ok": True, "email_id": result.get("id") if isinstance(result, dict) else None}
    except Exception as ex:
        logger.error(f"Resend error: {ex}")
        raise HTTPException(500, f"Send failed: {str(ex)[:200]}")

PROMPT_SYSTEM = """You are a gentle wellness journaling coach. Given a user's recent mood, energy, and tags, output ONE short, warm 3-6 word writing prompt they can use today. Reply with ONLY the prompt text — no quotes, no preface, no punctuation at the end. Examples: 'One kind thing today', 'Where did rest hide today', 'A tiny win worth naming'. Keep it non-diagnostic, non-therapy-y, non-clichéd."""

@api.get("/journal/prompt")
async def journal_prompt(user=Depends(get_current_user)):
    latest = await db.checkins.find_one({"user_id": user["id"]}, {"_id": 0}, sort=[("created_at", -1)])
    tags_agg = await db.journal.aggregate([
        {"$match": {"user_id": user["id"]}},
        {"$unwind": "$tags"},
        {"$group": {"_id": "$tags", "count": {"$sum": 1}}},
        {"$sort": {"count": -1}},
        {"$limit": 5},
    ]).to_list(5)
    top_tags = [t["_id"] for t in tags_agg]
    ctx_bits = []
    if latest:
        ctx_bits.append(f"mood={latest.get('mood')}, energy={latest.get('energy')}, stress={latest.get('stress')}, sleep={latest.get('sleep_hours')}h")
    if top_tags:
        ctx_bits.append(f"recent themes: {', '.join(top_tags)}")
    context = "; ".join(ctx_bits) or "no data yet"
    try:
        resp = await _gemini_text(PROMPT_SYSTEM, f"Context: {context}. Give me today's prompt.")
        prompt = str(resp).strip().strip('"').strip("'").rstrip(".!?")
        if len(prompt) > 80 or len(prompt) < 3:
            prompt = "One kind thing today"
        return {"prompt": prompt, "context": context}
    except Exception as ex:
        logger.warning(f"prompt fallback: {ex}")
        fallbacks = ["One kind thing today", "Where did rest hide today", "A tiny win worth naming", "Something you're carrying quietly"]
        return {"prompt": fallbacks[datetime.now(timezone.utc).day % len(fallbacks)], "context": context}

@api.get("/export")
async def export_data(user=Depends(get_current_user)):
    checkins = await db.checkins.find({"user_id": user["id"]}, {"_id": 0}).to_list(10000)
    journal = await db.journal.find({"user_id": user["id"]}, {"_id": 0}).to_list(10000)
    chat = await db.chat_messages.find({"user_id": user["id"]}, {"_id": 0}).to_list(10000)
    safety = await db.safety_events.find({"user_id": user["id"]}, {"_id": 0}).to_list(10000)
    return {
        "exported_at": datetime.now(timezone.utc).isoformat(),
        "user": {"id": user["id"], "email": user["email"], "name": user.get("name")},
        "checkins": checkins,
        "journal_entries": journal,
        "chat_messages": chat,
        "safety_events": safety,
    }

# ============ SEED DEMO DATA ============

async def seed_admin_and_demo():
    admin_email = os.environ.get("ADMIN_EMAIL", "admin@mindcare.ai").lower()
    admin_pw = os.environ.get("ADMIN_PASSWORD", "Admin@123")
    demo_email = os.environ.get("DEMO_EMAIL", "demo@mindcare.ai").lower()
    demo_pw = os.environ.get("DEMO_PASSWORD", "Demo@123")

    # Admin
    if not await db.users.find_one({"email": admin_email}):
        await db.users.insert_one({
            "id": str(uuid.uuid4()),
            "email": admin_email,
            "name": "Guardian Admin",
            "password_hash": hash_password(admin_pw),
            "onboarded": True,
            "created_at": datetime.now(timezone.utc).isoformat(),
        })
        logger.info(f"Seeded admin: {admin_email}")

    # Demo user with 14 days check-ins
    existing = await db.users.find_one({"email": demo_email})
    if existing:
        uid = existing["id"]
    else:
        uid = str(uuid.uuid4())
        await db.users.insert_one({
            "id": uid,
            "email": demo_email,
            "name": "Alex Chen",
            "password_hash": hash_password(demo_pw),
            "onboarded": True,
            "created_at": datetime.now(timezone.utc).isoformat(),
        })

    if await db.checkins.count_documents({"user_id": uid}) == 0:
        # Realistic 14 days data — sleep-mood strong correlation
        pattern = [
            (7.5, 7, 4, 7, 7),
            (6.0, 5, 6, 5, 5),
            (8.0, 8, 3, 8, 8),
            (5.5, 4, 7, 4, 4),
            (7.0, 6, 5, 6, 6),
            (8.5, 9, 2, 8, 9),
            (6.5, 6, 5, 6, 6),
            (4.5, 3, 8, 3, 3),
            (7.5, 7, 4, 7, 7),
            (8.0, 8, 3, 7, 8),
            (5.0, 4, 7, 4, 4),
            (7.5, 7, 4, 7, 7),
            (6.5, 6, 5, 5, 6),
            (8.0, 8, 3, 8, 8),
        ]
        now = datetime.now(timezone.utc)
        for i, (sleep, mood, stress, energy, focus) in enumerate(pattern):
            d = now - timedelta(days=13 - i)
            await db.checkins.insert_one({
                "id": str(uuid.uuid4()),
                "user_id": uid,
                "mood": mood,
                "sleep_hours": sleep,
                "stress": stress,
                "energy": energy,
                "focus": focus,
                "note": None,
                "created_at": d.replace(hour=9, minute=0, second=0, microsecond=0).isoformat(),
            })
        logger.info("Seeded demo check-ins")

    if await db.journal.count_documents({"user_id": uid}) == 0:
        journal_seeds = [
            "Had a rough morning but the walk in the park helped. Trying to be gentle with myself.",
            "Sleep has been strange this week. Meditation session before bed felt good tonight.",
            "Work presentation went well. Small wins feel underrated but they add up.",
            "Feeling low today. Not sure why. Reached out to a friend for a call.",
            "Grateful for the little things — coffee, sunlight, a good book.",
        ]
        now = datetime.now(timezone.utc)
        for i, txt in enumerate(journal_seeds):
            await db.journal.insert_one({
                "id": str(uuid.uuid4()),
                "user_id": uid,
                "content": txt,
                "mood": 5 + (i % 4),
                "created_at": (now - timedelta(days=12 - i * 2)).isoformat(),
            })

    if await db.safety_events.count_documents({"user_id": uid}) == 0:
        now = datetime.now(timezone.utc)
        pre_events = [
            {
                "id": str(uuid.uuid4()),
                "user_id": uid,
                "user_email": demo_email,
                "session_id": str(uuid.uuid4()),
                "message_id": str(uuid.uuid4()),
                "message_snippet": "I have been feeling really hopeless and alone lately, nothing seems to help.",
                "verdict": "CONCERN",
                "confidence": 0.82,
                "reason": "Persistent hopelessness and isolation signals detected.",
                "signals": ["hopeless", "alone", "nothing helps"],
                "resolution": "safe",
                "resolution_note": "User marked themselves as safe after companion check-in.",
                "resolved_at": (now - timedelta(days=3, hours=1)).isoformat(),
                "created_at": (now - timedelta(days=3)).isoformat(),
            },
            {
                "id": str(uuid.uuid4()),
                "user_id": uid,
                "user_email": demo_email,
                "session_id": str(uuid.uuid4()),
                "message_id": str(uuid.uuid4()),
                "message_snippet": "Sometimes I wonder if it would be easier not to be here anymore.",
                "verdict": "CRISIS",
                "confidence": 0.94,
                "reason": "Indirect suicidal ideation phrasing.",
                "signals": ["not to be here", "easier"],
                "resolution": None,
                "resolution_note": None,
                "created_at": (now - timedelta(hours=6)).isoformat(),
            },
        ]
        for ev in pre_events:
            await db.safety_events.insert_one(ev)
        logger.info("Seeded demo safety events")

app.include_router(api)

app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=os.environ.get("CORS_ORIGINS", "*").split(","),
    allow_methods=["*"],
    allow_headers=["*"],
)

@app.on_event("startup")
async def on_startup():
    try:
        await db.users.create_index("email", unique=True)
        await db.checkins.create_index([("user_id", 1), ("created_at", -1)])
        await db.safety_events.create_index([("user_id", 1), ("created_at", -1)])
        await db.chat_messages.create_index([("user_id", 1), ("session_id", 1), ("created_at", 1)])
        await seed_admin_and_demo()
    except Exception as e:
        logger.error(f"startup error: {e}")

@app.on_event("shutdown")
async def shutdown_db_client():
    client.close()
