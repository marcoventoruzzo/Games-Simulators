"""Refresh public portrait URLs from MediaWiki (Python standard library)."""
import concurrent.futures
import json
import urllib.parse
import urllib.request
from pathlib import Path
from engine import parse_catalog

ROOT = Path(__file__).resolve().parent
people = parse_catalog((ROOT / "catalog.txt").read_text())
names = sorted({p["title"] for p in people})

def batch(titles, lang="it"):
    params = dict(action="query",format="json",formatversion=2,origin="*",titles="|".join(titles),
        prop="pageimages|pageprops|info",piprop="thumbnail|name",pithumbsize=500,pilimit=50,
        pilicense="free",inprop="url",redirects=1)
    url=f"https://{lang}.wikipedia.org/w/api.php?"+urllib.parse.urlencode(params)
    req=urllib.request.Request(url,headers={"User-Agent":"Chi-e-family-quiz/1.0 (educational portrait quiz)"})
    try:
        with urllib.request.urlopen(req, timeout=20) as res: q=json.load(res).get("query",{})
    except Exception as exc:
        print("Batch failed:",exc);return {}
    renames={p["from"]:p["to"] for p in q.get("normalized",[])+q.get("redirects",[])}
    pages={p["title"]:p for p in q.get("pages",[])}
    results={}
    for name in titles:
        resolved=name
        for _ in range(5):
            if resolved not in renames:break
            resolved=renames[resolved]
        page=pages.get(resolved,{})
        image=page.get("thumbnail",{}).get("source")
        file=page.get("pageimage","")
        if image and "disambiguation" not in page.get("pageprops",{}) and not file.lower().endswith((".svg",".gif")):
            results[name]={"image":image.split("?")[0],"article":page.get("fullurl"),"file":file}
    return results

def gather(names,lang):
    batches=[names[i:i+35] for i in range(0,len(names),35)]
    output={}
    with concurrent.futures.ThreadPoolExecutor(max_workers=3) as pool:
        for result in pool.map(lambda b:batch(b,lang),batches):output.update(result)
    return output

if __name__ == "__main__":
    cache=gather(names,"it")
    cache.update(gather([n for n in names if n not in cache],"en"))
    (ROOT / "portraits.json").write_text(json.dumps(cache,ensure_ascii=False,separators=(",",":")))
    print(f"{len(cache)}/{len(names)} portrait URLs resolved")
