import json
from typing import Any, Dict, List, Optional
import requests

from app.config import settings


class AIProviderService:
    """Configurable LLM provider abstraction with transparent deterministic fallback."""

    def get_status(self) -> Dict[str, Any]:
        provider = settings.AI_PROVIDER
        if provider == "gemini" and settings.GEMINI_API_KEY:
            return {
                "provider": "gemini",
                "model": settings.GEMINI_MODEL,
                "mode": "live",
                "label": "Gemini Live (%s)" % settings.GEMINI_MODEL,
                "fallback_reason": None,
            }
        if provider == "openai" and settings.OPENAI_API_KEY:
            return {
                "provider": "openai",
                "model": settings.OPENAI_MODEL,
                "mode": "live",
                "label": "OpenAI Live (%s)" % settings.OPENAI_MODEL,
                "fallback_reason": None,
            }
        return {
            "provider": "local",
            "model": "careeros-contextual-v1",
            "mode": "deterministic_fallback",
            "label": "Local Contextual Intelligence Engine",
            "fallback_reason": "No GEMINI_API_KEY or OPENAI_API_KEY configured in backend/.env. Using deterministic profile-aware engine.",
        }

    def generate_text(self, system_prompt: str, user_prompt: str, temperature: float = 0.4) -> Dict[str, Any]:
        status = self.get_status()
        if status["provider"] == "gemini":
            try:
                url = (
                    "https://generativelanguage.googleapis.com/v1beta/models/%s:generateContent?key=%s"
                    % (settings.GEMINI_MODEL, settings.GEMINI_API_KEY)
                )
                payload = {
                    "system_instruction": {"parts": [{"text": system_prompt}]},
                    "contents": [{"role": "user", "parts": [{"text": user_prompt}]}],
                    "generationConfig": {"temperature": temperature, "maxOutputTokens": 1200},
                }
                resp = requests.post(url, json=payload, timeout=18)
                if resp.status_code == 200:
                    data = resp.json()
                    text = (
                        data.get("candidates", [{}])[0]
                        .get("content", {})
                        .get("parts", [{}])[0]
                        .get("text", "")
                        .strip()
                    )
                    if text:
                        return {"ok": True, "text": text, "status": status}
                return {
                    "ok": False,
                    "text": "",
                    "status": {
                        "provider": "local",
                        "model": "careeros-contextual-v1",
                        "mode": "deterministic_fallback",
                        "label": "Local Contextual Intelligence Engine",
                        "fallback_reason": "Gemini API returned HTTP %s; fell back to contextual engine." % resp.status_code,
                    },
                }
            except Exception as exc:
                return {
                    "ok": False,
                    "text": "",
                    "status": {
                        "provider": "local",
                        "model": "careeros-contextual-v1",
                        "mode": "deterministic_fallback",
                        "label": "Local Contextual Intelligence Engine",
                        "fallback_reason": "Gemini API unreachable (%s); fell back to contextual engine." % str(exc)[:80],
                    },
                }

        if status["provider"] == "openai":
            try:
                url = "https://api.openai.com/v1/chat/completions"
                headers = {
                    "Authorization": "Bearer %s" % settings.OPENAI_API_KEY,
                    "Content-Type": "application/json",
                }
                payload = {
                    "model": settings.OPENAI_MODEL,
                    "temperature": temperature,
                    "messages": [
                        {"role": "system", "content": system_prompt},
                        {"role": "user", "content": user_prompt},
                    ],
                }
                resp = requests.post(url, headers=headers, json=payload, timeout=18)
                if resp.status_code == 200:
                    data = resp.json()
                    text = data["choices"][0]["message"]["content"].strip()
                    if text:
                        return {"ok": True, "text": text, "status": status}
                return {
                    "ok": False,
                    "text": "",
                    "status": {
                        "provider": "local",
                        "model": "careeros-contextual-v1",
                        "mode": "deterministic_fallback",
                        "label": "Local Contextual Intelligence Engine",
                        "fallback_reason": "OpenAI API returned HTTP %s; fell back to contextual engine." % resp.status_code,
                    },
                }
            except Exception as exc:
                return {
                    "ok": False,
                    "text": "",
                    "status": {
                        "provider": "local",
                        "model": "careeros-contextual-v1",
                        "mode": "deterministic_fallback",
                        "label": "Local Contextual Intelligence Engine",
                        "fallback_reason": "OpenAI API unreachable (%s); fell back to contextual engine." % str(exc)[:80],
                    },
                }

        return {"ok": False, "text": "", "status": status}


ai_provider = AIProviderService()
