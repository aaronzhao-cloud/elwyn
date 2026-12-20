#!/usr/bin/env python3
"""
Generates machine translations for the multilingual Elwyn site.

Source of truth is English:
  - src/i18n/messages/en.json                (UI strings + server fallback strings)
  - src/data/tests/<slug>.json               (test definitions, questions, profiles)
  - src/data/questions.json                  (career test question bank)
  - src/data/jobs.json                       (career roles + RIASEC labels)

Outputs (all committed so the site builds without network access):
  - src/i18n/messages/<lang>.json
  - src/data/tests/i18n/<lang>/<slug>.json
  - src/data/tests/i18n/<lang>/career-questions.json
  - src/data/tests/i18n/<lang>/jobs.json
  - src/data/tests/i18n/index.ts             (imports for every locale)
  - src/i18n/messages/index.ts               (imports for every locale)

Usage:
  python3 scripts/translate_i18n.py                 # all locales from src/i18n/config.ts
  python3 scripts/translate_i18n.py de fr           # only these locales
  python3 scripts/translate_i18n.py --force de      # ignore the local cache

Translation uses the public Google Translate web endpoint (translate.googleapis.com).
In mainland China it needs a proxy: set TRANSLATE_PROXY (default http://127.0.0.1:7890),
or TRANSLATE_PROXY=none to connect directly. Results are cached in /tmp/elwyn_i18n_cache.
"""
from __future__ import annotations

import json
import os
import re
import sys
import time
import urllib.error
import urllib.parse
import urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
MSG_DIR = os.path.join(ROOT, "src/i18n/messages")
TEST_DIR = os.path.join(ROOT, "src/data/tests")
OUT_DIR = os.path.join(TEST_DIR, "i18n")
CACHE_DIR = os.environ.get("TRANSLATE_CACHE_DIR", "/tmp/elwyn_i18n_cache")

# Google Translate target codes (the site locale `pt` is Brazilian Portuguese).
GT_CODE = {"pt": "pt", "zh": "zh-CN"}
MAX_BATCH_CHARS = 1600
SLEEP_BETWEEN = 0.12

# Strings that should never be sent to the translator.
SKIP_KEYS = {"slug", "order", "engine", "id", "key", "dim", "trait", "code", "pair", "axes", "quadrants", "bands", "count", "priceUsd", "minutes"}


def load_locales() -> list[str]:
    """Non-English locale codes, read from the LOCALE_DEFS table in src/i18n/config.ts."""
    src = open(os.path.join(ROOT, "src/i18n/config.ts"), encoding="utf-8").read()
    m = re.search(r"LOCALE_DEFS\s*=\s*\[(.*?)\]\s*as const", src, re.S)
    if not m:
        return []
    return [c for c in re.findall(r"code:\s*'([a-z-]+)'", m.group(1)) if c != "en"]


def make_opener():
    proxy = os.environ.get("TRANSLATE_PROXY", "http://127.0.0.1:7890")
    if proxy and proxy.lower() != "none":
        return urllib.request.build_opener(urllib.request.ProxyHandler({"http": proxy, "https": proxy}))
    return urllib.request.build_opener()


class Translator:
    def __init__(self, lang: str, force: bool = False):
        self.lang = lang
        self.gt = GT_CODE.get(lang, lang)
        self.opener = make_opener()
        os.makedirs(CACHE_DIR, exist_ok=True)
        self.cache_path = os.path.join(CACHE_DIR, f"{lang}.json")
        self.cache: dict[str, str] = {}
        if not force and os.path.exists(self.cache_path):
            try:
                self.cache = json.load(open(self.cache_path, encoding="utf-8"))
            except Exception:
                self.cache = {}
        self.requests = 0

    def get(self, src: str) -> str:
        """Cached (or untranslated) value with placeholder casing repaired."""
        t = self.cache.get(src, src)
        fixed = fix_placeholders(src, t)
        if fixed != t:
            self.cache[src] = fixed
        return fixed

    def save_cache(self):
        tmp = self.cache_path + ".tmp"
        json.dump(self.cache, open(tmp, "w", encoding="utf-8"), ensure_ascii=False)
        os.replace(tmp, self.cache_path)

    def _request(self, texts: list[str]) -> list[str]:
        q = "\n".join(texts)
        url = "https://translate.googleapis.com/translate_a/single?" + urllib.parse.urlencode(
            {"client": "gtx", "sl": "en", "tl": self.gt, "dt": "t", "q": q}
        )
        req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
        last_err: Exception | None = None
        for attempt in range(4):
            try:
                self.requests += 1
                data = json.load(self.opener.open(req, timeout=30))
                out = "".join(seg[0] for seg in data[0] if seg and seg[0])
                lines = out.split("\n")
                if len(lines) != len(texts):
                    raise ValueError(f"line mismatch {len(lines)} != {len(texts)}")
                return [ln.strip() for ln in lines]
            except Exception as e:  # noqa: BLE001
                last_err = e
                time.sleep(1.5 * (attempt + 1))
        raise RuntimeError(f"translate failed ({self.lang}): {last_err}")


    def translate_many(self, texts: list[str]) -> list[str]:
        """Translate a list of strings; returns the same length, in order."""
        need = [
            t
            for t in dict.fromkeys(texts)
            if t not in self.cache or not placeholders_ok(t, self.cache[t])
        ]
        for t in need:
            self.cache.pop(t, None)
        # Batch up the missing strings by character budget.
        batch: list[str] = []
        size = 0
        batches: list[list[str]] = []
        for t in need:
            if batch and size + len(t) + 1 > MAX_BATCH_CHARS:
                batches.append(batch)
                batch, size = [], 0
            batch.append(t)
            size += len(t) + 1
        if batch:
            batches.append(batch)

        done = 0
        for b in batches:
            try:
                res = self._request([protect_placeholders(x)[0] for x in b])
                for src, dst in zip(b, res):
                    _, names = protect_placeholders(src)
                    self.cache[src] = restore_placeholders(dst, names, src)
            except Exception as e:  # noqa: BLE001
                if len(b) == 1:
                    raise
                # A batch failed as a whole (usually line-count mismatch): split it in half.
                mid = len(b) // 2
                for half in (b[:mid], b[mid:]):
                    try:
                        res = self._request([protect_placeholders(x)[0] for x in half])
                        for src, dst in zip(half, res):
                            _, names = protect_placeholders(src)
                            self.cache[src] = restore_placeholders(dst, names, src)
                    except Exception:
                        for src in half:
                            if src not in self.cache:
                                _, names = protect_placeholders(src)
                                dst = self._request([protect_placeholders(src)[0]])[0]
                                self.cache[src] = restore_placeholders(dst, names, src)
            done += len(b)
            if done % 200 < len(b):
                self.save_cache()
                print(f"  [{self.lang}] {len(self.cache)} strings cached", flush=True)
            time.sleep(SLEEP_BETWEEN)
        self.save_cache()
        return [self.get(t) for t in texts]


PLACEHOLDER_RE = re.compile(r"\{([A-Za-z_][A-Za-z0-9_]*)\}")


def protect_placeholders(src: str) -> tuple[str, list[str]]:
    """Swap {name} for <<0>> tokens so Google leaves them intact."""
    names: list[str] = []

    def rep(m: re.Match) -> str:
        names.append(m.group(1))
        return f"<<{len(names) - 1}>>"

    return PLACEHOLDER_RE.sub(rep, src), names


def restore_placeholders(dst: str, names: list[str], src: str) -> str:
    """Put {name} back. If Google dropped/mangled a token, fall back to the English source."""
    if not names:
        return dst
    out = dst
    for i, n in enumerate(names):
        out = re.sub(r"<<\s*%d\s*>>" % i, "{" + n + "}", out)
    if sorted(PLACEHOLDER_RE.findall(out)) != sorted(names):
        return src
    return out


def placeholders_ok(src: str, dst: str) -> bool:
    return sorted(m.lower() for m in PLACEHOLDER_RE.findall(src)) == sorted(
        m.lower() for m in PLACEHOLDER_RE.findall(dst)
    )


def fix_placeholders(src: str, dst: str) -> str:
    """Google Translate sometimes capitalises {name} -> {Name}; restore the source casing."""
    names = {m.lower(): m for m in PLACEHOLDER_RE.findall(src)}
    if not names:
        return dst

    def repl(m):
        orig = names.get(m.group(1).lower())
        return "{" + orig + "}" if orig else m.group(0)

    return PLACEHOLDER_RE.sub(repl, dst)


def needs_translation(s: str) -> bool:
    # Skip strings with no letters (numbers, symbols, prices) and pure placeholders.
    stripped = re.sub(r"\{[a-zA-Z_][a-zA-Z0-9_]*\}", "", s)
    return bool(re.search(r"[A-Za-z]{2,}", stripped))


def pretranslate(tr: Translator, strings: list[str]):
    todo = [s for s in dict.fromkeys(strings) if isinstance(s, str) and needs_translation(s) and (s not in tr.cache or not placeholders_ok(s, tr.cache[s]))]
    if todo:
        tr.translate_many(todo)


def map_strings(tr: Translator, v):
    if isinstance(v, str):
        if not needs_translation(v):
            return v
        return tr.get(v)
    if isinstance(v, list):
        return [map_strings(tr, x) for x in v]
    if isinstance(v, dict):
        return {k: (x if k in SKIP_KEYS else map_strings(tr, x)) for k, x in v.items()}
    return v


def collect_strings(v, key=None):
    if key in SKIP_KEYS:
        return []
    if isinstance(v, str):
        return [v] if needs_translation(v) else []
    if isinstance(v, list):
        out = []
        for x in v:
            out += collect_strings(x)
        return out
    if isinstance(v, dict):
        out = []
        for k, x in v.items():
            out += collect_strings(x, k)
        return out
    return []


def test_override(test: dict) -> dict:
    """Only the translatable fields of a test definition (structure/scoring stays English)."""
    out = {}
    for k in ("slug", "order", "engine", "priceUsd", "minutes", "perDim", "pairs", "axes", "quadrants", "count", "bands", "showBars"):
        if k in test:
            out[k] = test[k]
    for k in ("title", "navTitle", "tagline", "metaDescription", "resultLabel", "resultMeta", "barsTitle", "disclaimer"):
        if k in test:
            out[k] = test[k]
    for k in ("locked", "intro", "highlights"):
        if k in test:
            out[k] = test[k]
    if test.get("faq"):
        out["faq"] = [{"q": f["q"], "a": f["a"]} for f in test["faq"]]
    if test.get("dimensions"):
        out["dimensions"] = [{"key": d["key"], "name": d["name"]} for d in test["dimensions"]]
    if test.get("questions"):
        out["questions"] = [{"id": q["id"], "text": q["text"]} for q in test["questions"]]
    if test.get("profiles"):
        profiles = {}
        for pid, p in test["profiles"].items():
            profiles[pid] = {k: v for k, v in p.items() if k in ("name", "tagline", "summary", "strengths", "growth", "work", "relationships", "tips")}
        out["profiles"] = profiles
    return out


def career_questions_override(q: dict) -> dict:
    return {
        "bigfive": [{"id": x["id"], "text": x["text"]} for x in q.get("bigfive", [])],
        "interests": [{"id": x["id"], "text": x["text"]} for x in q.get("interests", [])],
        "career": [{"id": x["id"], "text": x["text"], "options": [{"text": o["text"]} for o in x["options"]]} for x in q.get("career", [])],
    }


def jobs_override(j: dict) -> dict:
    return {
        "riasecLabels": j.get("riasecLabels", {}),
        "roles": {r["id"]: {"title": r["title"], "work": r["work"], "watchOut": r["watchOut"]} for r in j.get("roles", [])},
    }


def write_json(path: str, data):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    json.dump(data, open(path, "w", encoding="utf-8"), ensure_ascii=False, indent=2)
    open(path, "a", encoding="utf-8").write("\n")


def translate_locale(lang: str, force: bool = False):
    tr = Translator(lang, force)
    en_msgs = json.load(open(os.path.join(MSG_DIR, "en.json"), encoding="utf-8"))
    tests = {}
    for name in sorted(os.listdir(TEST_DIR)):
        if name.endswith(".json"):
            tests[name[:-5]] = json.load(open(os.path.join(TEST_DIR, name), encoding="utf-8"))
    questions = json.load(open(os.path.join(ROOT, "src/data/questions.json"), encoding="utf-8"))
    jobs = json.load(open(os.path.join(ROOT, "src/data/jobs.json"), encoding="utf-8"))

    overrides = {slug: test_override(t) for slug, t in tests.items()}
    q_over = career_questions_override(questions)
    j_over = jobs_override(jobs)

    all_strings: list[str] = []
    all_strings += collect_strings(en_msgs)
    for o in overrides.values():
        all_strings += collect_strings(o)
    all_strings += collect_strings(q_over)
    all_strings += collect_strings(j_over)

    todo = [s for s in dict.fromkeys(all_strings) if s not in tr.cache or not placeholders_ok(s, tr.cache[s])]
    print(f"[{lang}] {len(dict.fromkeys(all_strings))} unique strings, {len(todo)} to translate", flush=True)
    # Send in chunks so progress is visible and cached locally.
    for i in range(0, len(todo), 600):
        tr.translate_many(todo[i : i + 600])

    write_json(os.path.join(MSG_DIR, f"{lang}.json"), map_strings(tr, en_msgs))
    for slug, o in overrides.items():
        write_json(os.path.join(OUT_DIR, lang, f"{slug}.json"), map_strings(tr, o))
    write_json(os.path.join(OUT_DIR, lang, "career-questions.json"), map_strings(tr, q_over))
    write_json(os.path.join(OUT_DIR, lang, "jobs.json"), map_strings(tr, j_over))
    print(f"[{lang}] done, {tr.requests} requests this run", flush=True)


def write_indexes(locales: list[str]):
    lines = ["// Generated by scripts/translate_i18n.py. Do not edit by hand.", "import type { SiteLang } from '../config';"]
    lines.append("import en from './en.json';")
    for l in locales:
        lines.append(f"import {l} from './{l}.json';")
    lines.append("")
    lines.append("export type Messages = typeof en;")
    lines.append("")
    lines.append("const MESSAGES: Record<SiteLang, Messages> = { en, " + ", ".join(locales) + " } as unknown as Record<SiteLang, Messages>;")
    lines.append("")
    lines.append("export function getMessages(lang: SiteLang): Messages {")
    lines.append("  return MESSAGES[lang] ?? en;")
    lines.append("}")
    lines.append("")
    open(os.path.join(MSG_DIR, "index.ts"), "w", encoding="utf-8").write("\n".join(lines))

    slugs = sorted(f[:-5] for f in os.listdir(TEST_DIR) if f.endswith(".json"))
    lines = ["// Generated by scripts/translate_i18n.py. Do not edit by hand."]
    lines.append("export interface TestOverride {")
    lines.append("  slug: string;")
    lines.append("  [key: string]: unknown;")
    lines.append("}")
    lines.append("export interface LocaleBundle {")
    lines.append("  tests: Record<string, TestOverride>;")
    lines.append("  questions: Record<string, unknown>;")
    lines.append("  jobs: Record<string, unknown>;")
    lines.append("}")
    for l in locales:
        lines.append("")
        lines.append(f"import {l}Questions from './{l}/career-questions.json';")
        lines.append(f"import {l}Jobs from './{l}/jobs.json';")
        for s in slugs:
            ident = l + "".join(p.capitalize() for p in s.split("-"))
            lines.append(f"import {ident} from './{l}/{s}.json';")
    lines.append("")
    lines.append("export const LOCALE_BUNDLES: Record<string, LocaleBundle> = {")
    for l in locales:
        lines.append(f"  {l}: {{")
        lines.append(f"    questions: {l}Questions as unknown as Record<string, unknown>,")
        lines.append(f"    jobs: {l}Jobs as unknown as Record<string, unknown>,")
        lines.append("    tests: {")
        for s in slugs:
            ident = l + "".join(p.capitalize() for p in s.split("-"))
            lines.append(f"      '{s}': {ident} as unknown as TestOverride,")
        lines.append("    },")
        lines.append("  },")
    lines.append("};")
    lines.append("")
    open(os.path.join(OUT_DIR, "index.ts"), "w", encoding="utf-8").write("\n".join(lines))


def main():
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    force = "--force" in sys.argv
    locales = load_locales()
    targets = args or locales
    for l in targets:
        if l not in locales:
            print(f"unknown locale {l}; known: {locales}")
            sys.exit(1)
        translate_locale(l, force)
    # Indexes are only rewritten once every locale file exists.
    missing = [l for l in locales if not os.path.exists(os.path.join(MSG_DIR, f"{l}.json"))]
    if not missing:
        write_indexes(locales)
        print("indexes written")


if __name__ == "__main__":
    main()