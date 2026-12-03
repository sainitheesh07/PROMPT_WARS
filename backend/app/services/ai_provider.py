import json
from typing import Any, Dict, List, Optional
import requests

from app.config import settings


class AIProviderService:
    """Configurable LLM provider abstraction with transparent deterministic fallback."""

    def __init__(self) -> None:
        self._session = requests.Session()

    @staticmethod
    def _fallback_response(reason: str) -> Dict[str, Any]:
        return {
            "ok": False,
            "text": "",
            "status": {
                "provider": "local",
                "model": "careeros-contextual-v1",
                "mode": "deterministic_fallback",
                "label": "Local Contextual Intelligence Engine",
                "fallback_reason": reason,
            },
        }

    def get_status(self) -> Dict[str, Any]:
        """Return active AI provider configuration and fallback metadata."""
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
        return self._fallback_response(
            "No GEMINI_API_KEY or OPENAI_API_KEY configured in backend/.env. Using deterministic profile-aware engine."
        )["status"]

    def generate_text(self, system_prompt: str, user_prompt: str, temperature: float = 0.4) -> Dict[str, Any]:
        """Generate completion text from the configured LLM provider with fallback."""
        status = self.get_status()
        if status["provider"] == "gemini":
            try:
                url = (
                    "https://generativelanguage.googleapis.com/v1beta/models/%s:generateContent"
                    % settings.GEMINI_MODEL
                )
                headers = {
                    "Content-Type": "application/json",
                    "x-goog-api-key": settings.GEMINI_API_KEY,
                }
                payload = {
                    "system_instruction": {"parts": [{"text": system_prompt}]},
                    "contents": [{"role": "user", "parts": [{"text": user_prompt}]}],
                    "generationConfig": {"temperature": temperature, "maxOutputTokens": 1200},
                }
                resp = self._session.post(url, headers=headers, json=payload, timeout=18)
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
                return self._fallback_response(
                    "Gemini API returned HTTP %s; fell back to contextual engine." % resp.status_code
                )
            except (requests.RequestException, KeyError, ValueError):
                return self._fallback_response(
                    "Gemini API unreachable; fell back to contextual engine."
                )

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
                resp = self._session.post(url, headers=headers, json=payload, timeout=18)
                if resp.status_code == 200:
                    data = resp.json()
                    text = data["choices"][0]["message"]["content"].strip()
                    if text:
                        return {"ok": True, "text": text, "status": status}
                return self._fallback_response(
                    "OpenAI API returned HTTP %s; fell back to contextual engine." % resp.status_code
                )
            except (requests.RequestException, KeyError, ValueError):
                return self._fallback_response(
                    "OpenAI API unreachable; fell back to contextual engine."
                )

        return {"ok": False, "text": "", "status": status}


ai_provider = AIProviderService()
