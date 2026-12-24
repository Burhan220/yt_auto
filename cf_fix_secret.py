import sys, json, requests, getpass, re

print("=== إضافة سر GITHUB_PAT إلى Cloudflare Worker ===")
account_id = input("1) الصق Cloudflare Account ID (32 حرفاً): ").strip()
if not re.match(r'^[a-f0-9]{32}$', account_id, re.I):
    print("⚠️ تحذير: Account ID عادة 32 حرفاً. تأكد من نسخه كاملاً.")

api_token = getpass.getpass("2) الصق Cloudflare API Token (لن يظهر أثناء اللصق): ").strip()
worker = input("3) اسم الـ Worker [اضغط Enter للافتراضي anqalla]: ").strip() or "anqalla"
gh_pat = getpass.getpass("4) الصق GitHub PAT (يبدأ بـ ghp_): ").strip()

if not api_token:
    sys.exit("❌ API Token فارغ")
if not (gh_pat.startswith("ghp_") or gh_pat.startswith("github_pat_")):
    print("⚠️ تحذير: GITHUB_PAT لا يبدو بالصيغة المتوقعة (ghp_...)")

headers = {
    "Authorization": f"Bearer {api_token}",
    "Content-Type": "application/json"
}

print("\n🔍 التحقق من توكن Cloudflare...")
r = requests.get("https://api.cloudflare.com/client/v4/user/tokens/verify", headers=headers, timeout=20)
data = r.json()
if not data.get("success"):
    print("❌ فشل التحقق من التوكن:", json.dumps(data.get("errors"), ensure_ascii=False))
    sys.exit(1)
print("✅ توكن Cloudflare صالح، الحالة:", data["result"].get("status"))

url = f"https://api.cloudflare.com/client/v4/accounts/{account_id}/workers/scripts/{worker}/secrets"
payload = {"name": "GITHUB_PAT", "text": gh_pat, "type": "secret_text"}

print(f"\n📤 جاري إضافة GITHUB_PAT إلى العامل '{worker}'...")
r = requests.put(url, headers=headers, json=payload, timeout=30)
try:
    res = r.json()
except Exception:
    print("❌ استجابة غير متوقعة:", r.status_code, r.text)
    sys.exit(1)

if not res.get("success"):
    print("❌ فشل الإضافة:", json.dumps(res.get("errors"), ensure_ascii=False))
    sys.exit(1)
print("🎉 تم حفظ السر GITHUB_PAT بنجاح في Cloudflare!")

print("\n📋 قائمة الأسرار الحالية في العامل:")
r2 = requests.get(url, headers=headers, timeout=20)
res2 = r2.json()
if res2.get("success"):
    for item in res2.get("result", []):
        print(" -", item.get("name"), f"({item.get('type')})")
else:
    print("⚠️ تعذر جلب القائمة:", res2.get("errors"))
