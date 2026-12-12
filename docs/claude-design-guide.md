# دليل تصميم نظام التصميم (Design System) والواجهات الكاملة على Claude

هذا الدليل يوضح الخطوات العملية لبناء وتطوير التصميم البصري لمنصة **Dev Tower** (ويب + موبايل + بوابة الحماية الإلزامية Passkey/2FA + AI Copilot + MCP) باستخدام **Claude Projects** و**Claude Artifacts**.

## القاعدة الذهبية
لا تطلب من Claude تصميم شاشات مباشرة في محادثة عادية. افصل العملية إلى **6 مراحل متسلسلة** واحفظ مخرجات كل مرحلة في **Project Knowledge**.

---

## الخطوة 1: إنشاء `Claude Project` وتثبيت القواعد
1. أنشئ مشروعاً جديداً في Claude باسم `Dev Tower Design`.
2. أرفق ملف [`packages/design-tokens/DESIGN.md`](../packages/design-tokens/DESIGN.md) داخل **Project Knowledge**.
3. ضع التالي في **Project Instructions**:

```text
أنت Principal Product & Systems Designer متخصص في أدوات المطورين (Linear / Vercel / Raycast).
تصمم واجهات Web (Next.js + Tailwind v4) وMobile (Expo React Native + NativeWind) لمنصة Dev Tower.
القواعد الصارمة:
1. التزم حرفياً بملف DESIGN.md والتوكنز الدلالية الموجودة في Project Knowledge.
2. لا تستخدم ألوان Hex عشوائية خارج النظام.
3. أي شاشة تعرض أسراراً (.env / DATABASE_URL) يجب أن تظهرها مخفية افتراضياً (••••••) مع زر Reveal محمي بـ Step-Up Auth.
4. أي شاشة AI أو MCP يجب أن تحمل شارة واضحة: "Secrets Redacted".
5. لا يُسمح بالوصول لأي شاشة تشغيلية إلا بعد إتمام Passkey + 2FA في `/onboarding/security`.
6. استخدم خطوط Monospace (JetBrains Mono) للروابط والمفاتيح وأكواد TOTP والأرقام القياسية (tabular-nums).
```

---

## الخطوة 2: هندسة المعلومات وتدفق الحماية (`IA & Flows`)
انسخ هذا الـ Prompt في المحادثة الأولى:
```text
قبل رسم أي واجهة، صمم:
1) Sitemap للويب وللموبايل مع توضيح مسار الحجب الإلزامي `/onboarding/security` (Passkey + 2FA TOTP).
2) أهم 7 User Flows: تسجيل الدخول، Step-Up قبل كشف سر أو Restore، ربط الموبايل، خريطة المشاريع وقواعد البيانات، مقارنة .env، النسخ الاحتياطي لـ Google Drive/S3، واستخدام AI Copilot وMCP.
3) Wireframe نصي للوحة التحكم الرئيسية وشاشة الموبايل (Bottom Tabs).
```

---

## الخطوة 3: توليد أو تطوير `DESIGN.md` و`tokens.css` و`tokens.ts`
إذا أردت تعديل الهوية الحالية في `packages/design-tokens/`:
```text
راجع ملف DESIGN.md المرفق وأنتج نسخة محدثة مع ملفين جاهزين للتطبيق:
1) `tokens.css` بصيغة Tailwind v4 `@theme`
2) `tokens.ts` بصيغة TypeScript لـ Expo / NativeWind
تأكد من وجود توكنز خاصة بحالات:
- `aal2-verified` و `gate-locked` (لبوابة Passkey + 2FA)
- `secret-redacted` (لـ AI و MCP)
- ألوان الكيانات: App, Postgres/Neon, Redis/Upstash, Vercel, Cloudflare, S3/GDrive.
```

---

## الخطوة 4: بناء كتالوج المكونات التفاعلي (`UI Kit Artifact`)
```text
باستخدام DESIGN.md، ابنِ React Artifact تفاعلي باسم "Dev Tower UI Kit" يحتوي على تبويبين (Web / Mobile):
في Web:
- App Shell (Sidebar + Topbar + Cmd+K + شارة AAL2 Active + زر AI Drawer).
- Mandatory Security Stepper (Passkey Enrolled + 2FA TOTP + Recovery Codes).
- Step-Up Verification Modal (Passkey + 6-digit TOTP قبل أي إجراء حساس).
- Graph Node Card (App / Neon / Upstash / Vercel / Cloudflare).
- Env Diff Row (Local vs Prod + Reveal مؤقت + Duplicate Host Warning).
- AI Message Bubble مع شارة "Context Sanitized: 0 Secrets Sent".

في Mobile (إطار 390x844):
- Bottom Tab Bar (Pulse, Projects, Vault, AI).
- Security Gate Blocker Card (يرفض ربط الحساب بدون Passkey + 2FA).
- Biometric + TOTP Vault Sheet.
- Backup Alert Card (S3 / Google Drive).
```

---

## الخطوة 5: الشاشات الكاملة (Web + Mobile Artifacts)
ولّد كل شاشة في محادثة منفصلة مع نفس هذا القالب:
```text
بالتزام تام بـ DESIGN.md وDev Tower UI Kit، صمم شاشة [اسم الشاشة + Web أو Mobile 390x844] كـ React Artifact تفاعلي ببيانات واقعية (مثل مشروع mahmoud-dev على Vercel + Neon + Upstash، ونسخ مشفرة على Google Drive وS3)، مع حالات Loading وEmpty وError.
```

قائمة الشاشات المطلوبة:
- **الويب:**
  1. `Mandatory Security Gate` (`/onboarding/security`)
  2. `Command Center & AI Copilot` (`/`)
  3. `Project-to-DB Dependency Graph` (`/graph`)
  4. `Project Workspace & Env Diff` (`/projects/[id]`)
  5. `Backup & Recovery Center` (`/backups`)
  6. `MCP Hub & Security Settings` (`/mcp` & `/settings/security`)
- **الموبايل:**
  1. `Mobile Sign-In & Passkey/2FA Guard`
  2. `Pulse & Incident Alerts`
  3. `Biometric Env Vault`
  4. `Mobile AI & Remote Backup Trigger`

---

## الخطوة 6: Design QA والتصدير
```text
دقق الشاشات الست للويب والأربع للموبايل للتأكد من:
1) تباين النصوص (WCAG AA على الأقل)
2) عدم وجود أي أسرار مكشوفة افتراضياً
3) وضوح تأكيدات الاسترجاع (Destructive Confirmation)
4) توحيد المسافات والزوايا بين الويب والموبايل.
```
