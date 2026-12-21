import sys, re

if len(sys.argv) < 2:
    raise SystemExit("Usage: python set_token.py YOUR_TOKEN")

token = sys.argv[1].strip()
if not (token.startswith("ghp_") or token.startswith("github_pat_")):
    raise SystemExit("❌ التوكن غير صحيح (يجب أن يبدأ بـ ghp_)")

with open("worker.js", "r", encoding="utf-8") as f:
    code = f.read()

new_code, n = re.subn(
    r'const\s+githubToken\s*=\s*env\.GITHUB_PAT[^;]*;',
    f'const githubToken = env.GITHUB_PAT || "{token}";',
    code,
    count=1
)

if n == 0:
    raise SystemExit("❌ لم يتم العثور على سطر githubToken داخل worker.js")

with open("worker.js", "w", encoding="utf-8") as f:
    f.write(new_code)

print("✅ تم حفظ التوكن داخل worker.js بنجاح")
