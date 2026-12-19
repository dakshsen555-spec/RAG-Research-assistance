import re
import httpx
from bs4 import BeautifulSoup
from tavily import TavilyClient
from config import TAVILY_API_KEY, is_valid_key

def scrape_url(url: str, max_chars: int = 2400) -> str:
    try:
        headers = {"User-Agent": "Mozilla/5.0 (compatible; RetrievalResearchCopilot/1.0)"}
        with httpx.Client(timeout=8.0, follow_redirects=True) as client:
            resp = client.get(url, headers=headers)
            resp.raise_for_status()
        soup = BeautifulSoup(resp.text, "html.parser")
        for tag in soup(["script", "style", "nav", "footer", "header", "aside"]):
            tag.decompose()
        paragraphs = [p.get_text(" ", strip=True) for p in soup.find_all(["p", "li", "h1", "h2", "h3"])]
        text = " ".join(p for p in paragraphs if len(p) > 30)
        text = re.sub(r"\s+", " ", text).strip()
        return text[:max_chars]
    except Exception:
        return ""

def _duckduckgo_fallback(query: str, max_results: int = 4) -> list[dict]:
    try:
        headers = {"User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64)"}
        with httpx.Client(timeout=8.0, follow_redirects=True) as client:
            resp = client.post("https://html.duckduckgo.com/html/", data={"q": query}, headers=headers)
            resp.raise_for_status()
        soup = BeautifulSoup(resp.text, "html.parser")
        results = []
        for item in soup.select(".result")[:max_results]:
            link = item.select_one(".result__a")
            snippet = item.select_one(".result__snippet")
            if not link:
                continue
            url = link.get("href", "")
            title = link.get_text(" ", strip=True)
            body = snippet.get_text(" ", strip=True) if snippet else ""
            if url.startswith("http"):
                scraped = scrape_url(url, max_chars=1200)
                results.append({
                    "title": title,
                    "url": url,
                    "content": scraped or body,
                    "source": "web_scrape",
                })
        return results
    except Exception:
        return []

def search_and_scrape(query: str, max_results: int = 4) -> list[dict]:
    if is_valid_key(TAVILY_API_KEY):
        try:
            client = TavilyClient(api_key=TAVILY_API_KEY)
            resp = client.search(query=query, max_results=max_results, include_raw_content=False)
            items = []
            for r in resp.get("results", []):
                content = (r.get("content") or "").strip()
                url = r.get("url", "")
                source = "tavily"
                if len(content) < 250 and url:
                    scraped = scrape_url(url, max_chars=1600)
                    if scraped:
                        content = scraped
                        source = "tavily+scrape"
                items.append({
                    "title": r.get("title") or url,
                    "url": url,
                    "content": content,
                    "source": source,
                })
            if items:
                return items
        except Exception:
            pass

    return _duckduckgo_fallback(query, max_results=max_results)
