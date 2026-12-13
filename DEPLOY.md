# نشر OGXmeet على الإنترنت

الطريقة الأبسط: **خدمة واحدة على Render** تقدّم الواجهة والسيرفر (Socket.IO) معاً، فلا حاجة لـ Vercel ولا لإعداد CORS.

## 1) ارفع المشروع إلى GitHub
```bash
cd OGXmeet
git init && git add . && git commit -m "OGXmeet"
git branch -M main
git remote add origin https://github.com/USERNAME/ogxmeet.git
git push -u origin main
```

## 2) انشر على Render
1. https://render.com ← New + ← **Blueprint** ← اختر المستودع (يقرأ `render.yaml` تلقائياً).
   أو New + ← Web Service بهذه القيم: Build `npm install && npm run build`، Start `npm start`.
2. بعد دقائق تحصل على رابط مثل `https://ogxmeet.onrender.com`.
3. تحقّق: افتح `/api/health` فيجب أن ترى `{"status":"ok"}`.

> الخطة المجانية تنام بعد 15 دقيقة بلا نشاط (أول زيارة تتأخر ~50 ثانية). للاستخدام الفعلي اختر خطة Starter.
> Render يعطي HTTPS تلقائياً، وهو شرط لعمل الكاميرا والميكروفون.

## 3) TURN (ضروري لتعمل المكالمات عبر كل الشبكات)
STUN وحده يفشل خلف بعض الشبكات (الجوال، الشركات). أضف TURN بإحدى الطرق:

**أ) خدمة جاهزة (الأسهل):** Metered.ca أو Cloudflare Calls أو Twilio. انسخ بيانات TURN منهم.

**ب) سيرفر خاص بـ coturn** (VPS بعنوان IP عام):
```bash
sudo apt install coturn
# /etc/turnserver.conf
listening-port=3478
fingerprint
lt-cred-mech
user=ogx:كلمة_سر_قوية
realm=turn.yourdomain.com
no-multicast-peers
```
وافتح المنافذ: 3478 (UDP+TCP) و 49152-65535 (UDP).

ثم في Render ← Environment أضف:
```
TURN_URLS=turn:HOST:3478?transport=udp,turn:HOST:3478?transport=tcp
TURN_USERNAME=ogx
TURN_CREDENTIAL=كلمة_سر_قوية
```
السيرفر يمرّر هذه الإعدادات للواجهة عبر `/api/ice` تلقائياً.

## 4) (اختياري) واجهة على Vercel + سيرفر على Render
إذا أردت فصلهما: انشر المجلد على Vercel، وأضف متغيراً `VITE_API_URL=https://ogxmeet.onrender.com`،
وفي Render ضع `ALLOWED_ORIGINS=https://your-app.vercel.app`.

## ملاحظات أمان
- غيّر `ALLOWED_ORIGINS` من `*` إلى نطاقك الفعلي.
- التصميم الحالي mesh: مناسب لـ 4–6 مشاركين تقريباً. للاجتماعات الأكبر استخدم SFU مثل LiveKit.
- رمز الغرفة هو الحماية الوحيدة حالياً؛ أضف تسجيل دخول قبل الاستخدام العام.
