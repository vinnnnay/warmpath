"""Pipeline configuration, permitted sources, and strict terms/robots compliance."""

from urllib.parse import urlparse

USER_AGENT = "WarmpathResearchBot/0.1 (educational-assignment; respects-robots-txt)"
REQUEST_TIMEOUT = 10
DOMAIN_DELAY_SECONDS = 0.4

# Explicitly forbidden domains (sites whose terms forbid automated scraping)
FORBIDDEN_DOMAINS = {
    "linkedin.com",
    "www.linkedin.com",
    "wellfound.com",
    "angel.co",
    "angellist.com",
    "crunchbase.com",
    "www.crunchbase.com",
    "glassdoor.com",
    "glassdoor.co.in",
    "naukri.com",
    "www.naukri.com",
    "ambitionbox.com",
    "tracxn.com",
    "pitchbook.com",
    "zoominfo.com",
    "apollo.io",
}

PERMITTED_SOURCES = [
    {
        "id": "yc_oss_directory",
        "name": "Y Combinator OSS Public Directory",
        "url": "https://yc-oss.github.io/api/companies/all.json",
        "terms_status": "permitted_open_mit_mirror",
        "notes": "Public MIT-licensed JSON export of YC public directory; filtered to India-based/India-founded companies.",
    },
    {
        "id": "wikidata_sparql",
        "name": "Wikidata SPARQL Endpoint",
        "url": "https://query.wikidata.org/sparql",
        "terms_status": "permitted_cc0_public_api",
        "notes": "CC0 structured data for Indian startups, founders, cities, and official websites.",
    },
    {
        "id": "github_public_api",
        "name": "GitHub Public REST API",
        "url": "https://api.github.com",
        "terms_status": "permitted_public_api_rate_limited",
        "notes": "Unauthenticated public orgs/repos/users API, cached locally to data/raw/.",
    },
    {
        "id": "company_websites",
        "name": "Official Company Websites (About / Team / Contact / security.txt)",
        "url": "various",
        "terms_status": "permitted_robots_txt_checked",
        "notes": "Fetched only when robots.txt explicitly allows USER_AGENT, rate-limited >= 0.4s per host.",
    },
    {
        "id": "hand_curated_shortlist",
        "name": "Hand-Curated Indian Startups Shortlist",
        "url": "local://pipeline/curated_seed.py",
        "terms_status": "permitted_manual_curation",
        "notes": "Hand-checked Indian startups with explicit pick reasons and public website URLs.",
    },
]


def is_forbidden_url(url: str) -> bool:
    """Return True if URL belongs to a domain that forbids scraping."""
    if not url:
        return True
    try:
        host = urlparse(url).netloc.lower().split(":")[0]
    except Exception:
        return True
    if not host:
        return True
    for forbidden in FORBIDDEN_DOMAINS:
        if host == forbidden or host.endswith("." + forbidden):
            return True
    return False
