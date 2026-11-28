"""Save web pages as small Markdown files, so Claude reads text instead of web pages.

Usage:
    python save_pages.py URL [URL ...]
    python save_pages.py urls.txt        (one URL per line, # for comments)
    python save_pages.py saved.html      (a page you saved from your browser)
    python save_pages.py FOLDER          (every .html file in that folder)
    python save_pages.py "Downloads/*Neoseeker*.html"

Some sites (Neoseeker is one) refuse scripts with a 403. Do not work around that:
save each page from the browser with Ctrl+S, then give this script the files.
A saved page keeps its web address as its Source when the file records one.

Files go to ./pages. A page already saved is not downloaded again.
Standard library only. Pages that need JavaScript or a login will come out empty.
"""
import glob
import hashlib
import re
import shutil
import subprocess
import sys
import time
import urllib.error
import urllib.request
import urllib.robotparser
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import urlsplit

AGENT = "save-pages/1.0"
OUT = Path("pages")
SKIP = {"script", "style", "noscript", "svg", "nav", "header", "footer", "aside",
        "form", "button", "select", "iframe", "template"}
BLOCK = {"p", "div", "section", "article", "main", "ul", "ol", "table", "tr",
         "blockquote", "dl", "dt", "dd", "figure", "figcaption"}


class ToMarkdown(HTMLParser):
    def __init__(self):
        super().__init__()
        self.all, self.main, self.title = [], [], ""
        self.skip = []      # open tags whose content is dropped
        self.in_main = 0
        self.in_title = False
        self.pre = None     # text of the open <pre>, kept exactly as written
        self.blocks = []    # finished <pre> blocks

    def emit(self, text):
        self.all.append(text)
        if self.in_main:
            self.main.append(text)

    def handle_starttag(self, tag, attrs):
        if tag in SKIP:
            self.skip.append(tag)
        elif tag == "title" and not self.skip:  # icons have a <title> too
            self.in_title = True
        elif tag in ("main", "article"):
            self.in_main += 1
        if self.skip:
            return
        if self.pre is not None:
            if tag == "br":
                self.pre.append("\n")
            return
        if tag == "pre":
            self.pre = []
        elif re.fullmatch(r"h[1-6]", tag):
            self.emit("\n\n" + "#" * int(tag[1]) + " ")
        elif tag == "li":
            self.emit("\n- ")
        elif tag == "br" or tag in BLOCK:
            self.emit("\n")
        elif tag in ("td", "th"):
            self.emit(" | ")
        elif tag == "img":
            alt = (dict(attrs).get("alt") or "").strip()
            if alt:
                self.emit(f" [image: {alt}] ")

    def handle_endtag(self, tag):
        if self.skip:
            if tag == self.skip[-1]:
                self.skip.pop()
            return
        if self.pre is not None:
            if tag == "pre":
                self.close_pre()
            return
        if tag == "title":
            self.in_title = False
        elif tag in ("main", "article"):
            self.in_main = max(0, self.in_main - 1)
        elif tag in BLOCK or re.fullmatch(r"h[1-6]", tag):
            self.emit("\n")

    def handle_data(self, data):
        if self.skip:
            return
        if self.in_title:
            self.title += data
        elif self.pre is not None:
            self.pre.append(data)
        else:
            self.emit(re.sub(r"\s+", " ", data))

    def close_pre(self):
        text = "".join(self.pre).strip("\r\n")
        self.pre = None
        if text.strip():
            # A placeholder keeps tidy() from touching the block's spacing.
            self.emit(f"\n\x00{len(self.blocks)}\x00\n")
            self.blocks.append(f"```\n{text}\n```")


def tidy(parts):
    lines = [line.strip() for line in "".join(parts).split("\n")]
    lines = [line for line in lines if not re.fullmatch(r"-|#{1,6}", line)]  # empty items
    return re.sub(r"\n{3,}", "\n\n", "\n".join(lines)).strip()


def convert(html):
    parser = ToMarkdown()
    parser.feed(html.replace("\x00", ""))
    parser.close()
    if parser.pre is not None:
        parser.close_pre()
    main, everything = tidy(parser.main), tidy(parser.all)

    def restore(text):
        return re.sub("\x00(\\d+)\x00", lambda m: parser.blocks[int(m[1])], text)

    main, everything = restore(main), restore(everything)
    # Use the <main>/<article> text unless it holds only a small part of the page.
    body = main if len(main) > len(everything) * 0.3 else everything
    return parser.title.strip(), body


def file_for(url):
    slug = re.sub(r"[^a-z0-9]+", "-", urlsplit(url).path.lower()).strip("-")[-60:]
    return OUT / f"{slug or 'index'}-{hashlib.sha1(url.encode()).hexdigest()[:6]}.md"


def fetch(url):
    request = urllib.request.Request(url, headers={"User-Agent": AGENT})
    try:
        with urllib.request.urlopen(request, timeout=30) as reply:
            charset = reply.headers.get_content_charset() or "utf-8"
            return reply.read().decode(charset, "replace")
    except urllib.error.URLError as error:
        if "CERTIFICATE_VERIFY_FAILED" not in str(error) or not shutil.which("curl"):
            raise
    # Python can reject certificates that Windows accepts; curl still verifies them.
    result = subprocess.run(
        ["curl", "-sSfL", "--max-time", "30", "--proto", "=http,https", "-A", AGENT, "--", url],
        capture_output=True, check=True)
    return result.stdout.decode("utf-8", "replace")


def allowed(url, cache={}):
    parts = urlsplit(url)
    root = f"{parts.scheme}://{parts.netloc}"
    if root not in cache:
        rules = urllib.robotparser.RobotFileParser()
        try:
            rules.parse(fetch(root + "/robots.txt").splitlines())
        except (OSError, subprocess.CalledProcessError):
            rules.parse([])  # no readable robots.txt
        cache[root] = rules
    return cache[root].can_fetch(AGENT, url)


def write(target, source, html):
    title, body = convert(html)
    OUT.mkdir(exist_ok=True)
    target.write_text(f"# {title}\n\nSource: {source}\n\n{body}\n", encoding="utf-8")
    note = "  (very little text, check it)" if len(body) < 500 else ""
    return f"saved {len(html):,} -> {len(body):,} characters  {target}{note}"


def address_in(html):
    """The web address a browser-saved page came from, or "" if it does not say."""
    found = (re.search(r"<!-- saved from url=\(\d+\)(https?://\S+?) -->", html)
             or re.search(r"""<link[^>]+rel=["']canonical["'][^>]*href=["'](https?://[^"']+)""", html)
             or re.search(r"""<meta[^>]+property=["']og:url["'][^>]*content=["'](https?://[^"']+)""", html))
    return found[1] if found else ""


def expand(arg):
    """A folder or a wildcard becomes the saved pages in it; anything else is kept."""
    if "://" in arg:
        return [arg]
    path = Path(arg)
    if path.is_dir():
        found = [str(f) for f in sorted(path.iterdir()) if f.suffix.lower() in (".html", ".htm")]
    elif not path.exists() and ("*" in arg or "?" in arg):
        found = sorted(glob.glob(arg))  # PowerShell and cmd leave wildcards to the program
    else:
        return [arg]
    if not found:
        print(f"NOTHING FOUND  {arg}")
    return found


def save(url):
    local = url.lower().endswith((".html", ".htm")) and Path(url).is_file()
    if local:
        html = Path(url).read_text(encoding="utf-8-sig", errors="replace")
        source = address_in(html)
        target = file_for(source) if source else OUT / f"{Path(url).stem}.md"
        if target.exists():
            return f"already saved  {target}"
        return write(target, source or Path(url).name, html)
    target = file_for(url)
    if target.exists():
        return f"already saved  {target}"
    if urlsplit(url).scheme not in ("http", "https"):
        return f"SKIPPED (not a web address)  {url}"
    if not allowed(url):
        return f"SKIPPED (site disallows scripts)  {url}"
    result = write(target, url, fetch(url))
    time.sleep(1)  # be gentle with the site
    return result


def main(args):
    urls = []
    for arg in args:
        if arg.endswith(".txt") and Path(arg).is_file():
            lines = Path(arg).read_text(encoding="utf-8-sig").splitlines()
            urls += [l.strip() for l in lines if l.strip() and not l.startswith("#")]
        else:
            urls += expand(arg)
    if not args:
        print(__doc__)
    for url in urls:
        try:
            print(save(url))
        except Exception as error:  # one bad page should not stop the rest
            print(f"FAILED  {url}  ({error})")
            if getattr(error, "code", None) == 403:
                print("        The site refuses scripts. Save the page with Ctrl+S, then pass the file.")


if __name__ == "__main__":
    main(sys.argv[1:])
