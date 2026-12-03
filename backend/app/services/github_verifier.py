import re
from typing import Any, Dict, Optional, Tuple
import requests


def parse_github_url(url: str) -> Optional[Tuple[str, str]]:
    """Extract (owner, repo) from a valid GitHub repository URL."""
    if not url:
        return None
    cleaned = url.strip()
    m = re.match(r"^https?://(?:www\.)?github\.com/([A-Za-z0-9_.-]+)/([A-Za-z0-9_.-]+)(?:[/?#].*)?$", cleaned)
    if not m:
        return None
    owner = m.group(1)
    repo = m.group(2).removesuffix(".git") if hasattr(str, "removesuffix") else re.sub(r"\.git$", "", m.group(2))
    return owner, repo


def inspect_github_repository(github_url: str) -> Dict[str, Any]:
    """Inspect a public GitHub repository via GitHub REST API with graceful fallback."""
    parsed = parse_github_url(github_url)
    if not parsed:
        return {
            "verified": False,
            "source": "invalid_url",
            "reason": "Provide a valid public GitHub URL (https://github.com/owner/repo).",
        }

    owner, repo = parsed
    headers = {"Accept": "application/vnd.github+json", "User-Agent": "CareerOS-Verifier/1.0"}

    try:
        with requests.Session() as session:
            session.headers.update(headers)
            repo_resp = session.get(
                "https://api.github.com/repos/%s/%s" % (owner, repo),
                timeout=6,
            )
            if repo_resp.status_code != 200:
                return {
                    "verified": False,
                    "source": "github_unavailable",
                    "owner": owner,
                    "repo": repo,
                    "reason": "GitHub API returned HTTP %s (private repo, non-existent, or rate-limited). Using description-based rubric fallback." % repo_resp.status_code,
                }

            repo_data = repo_resp.json()
            lang_resp = session.get(
                "https://api.github.com/repos/%s/%s/languages" % (owner, repo),
                timeout=6,
            )
            languages = list(lang_resp.json().keys()) if lang_resp.status_code == 200 else []

            contents_resp = session.get(
                "https://api.github.com/repos/%s/%s/contents" % (owner, repo),
                timeout=6,
            )
        file_names = []
        if contents_resp.status_code == 200 and isinstance(contents_resp.json(), list):
            file_names = [item.get("name", "").lower() for item in contents_resp.json()]

        has_readme = any(f.startswith("readme") for f in file_names)
        has_tests = any("test" in f for f in file_names)
        has_docker = any("dockerfile" in f or "docker-compose" in f for f in file_names)
        has_ci = ".github" in file_names

        return {
            "verified": True,
            "source": "github_live",
            "owner": owner,
            "repo": repo,
            "full_name": repo_data.get("full_name"),
            "description": repo_data.get("description") or "",
            "stars": repo_data.get("stargazers_count", 0),
            "forks": repo_data.get("forks_count", 0),
            "default_branch": repo_data.get("default_branch", "main"),
            "pushed_at": repo_data.get("pushed_at", ""),
            "languages": languages,
            "signals": {
                "has_readme": has_readme,
                "has_tests": has_tests,
                "has_docker": has_docker,
                "has_ci": has_ci,
            },
            "html_url": repo_data.get("html_url"),
        }
    except (requests.RequestException, ValueError):
        return {
            "verified": False,
            "source": "github_offline_fallback",
            "owner": owner,
            "repo": repo,
            "reason": "GitHub API unreachable or timed out. Using project rubric fallback.",
        }
