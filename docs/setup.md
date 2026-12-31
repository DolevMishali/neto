# הקמה חד-פעמית

בכל רגע `npm run doctor` מראה מה חסר. הוא בודק רק שמות של סודות, לא את הערכים. שמות התפריטים ב-Supabase, ב-GitHub וב-Cloudflare משתנים מדי פעם.

**סודות** מקלידים ישירות ב-GitHub. לא בצ'אט, לא בקוד ולא בקובץ. כתובת הפרויקט ומפתח `publishable` אינם סוד, ונשמרים ב-`accounts.json`.

| | בדיקות | ייצור |
|---|---|---|
| Supabase | `neto-staging` | `neto-prod`, פרנקפורט |
| Cloudflare Worker | `neto-staging` | `neto-pilot` |
| משתמשים | מומצאים בלבד | אנשי הפיילוט |

## 1. פרויקט Supabase
לכל אחד משני הפרויקטים:

1. בייצור: פרויקט חדש באזור **Central EU (Frankfurt)**. אי אפשר לשנות אחר כך. בתוכנית החינמית מותרים שני פרויקטים פעילים.
2. סיסמת המסד: לייצר אוטומטית ולשמור במנהל הסיסמאות.
3. Authentication:

| הגדרה | ערך |
|---|---|
| Allow new users to sign up | **כבוי** |
| כניסה אנונימית | כבוי |
| ספקי כניסה | Email בלבד |
| אורך סיסמה מינימלי | 6 |
| אימות דו-שלבי (TOTP) | פעיל |
| Site URL | כתובת האתר |
| Redirect URLs | כתובת האתר ואחריה `/recovery.html` |

4. Edge Functions ← Secrets: `SITE_ORIGINS` = כתובת האתר, בלי `/` בסוף.
5. את הכתובת ואת מפתח ה-`publishable` מכניסים ל-`accounts.json`, ב-PR.

**את המסד ואת פונקציית הניהול לא מתקינים ידנית.** GitHub עושה זאת. את פרויקט הבדיקות הוא גם מנקה: `npm run preview -- --reset`. **הפקודה מוחקת את מה שיש שם**, ולכן יש שם רק נתונים מומצאים.

## 2. מפתחות
- **Supabase**, אחד לכל פרויקט (Account ← Access Tokens): מוגבל לפרויקט הזה. Edge Functions: read and write. עוד ארבע, read בלבד: Migrations, Project settings, API keys, Connection pooling. בלי האחרונה GitHub לא מתחבר למסד (`IPv6 is not supported`). **לא** מוסיפים API key secrets: בלעדיה מופיעה רק אזהרה.
- **Cloudflare**, אחד לכל Worker: הרשאת Editor ל-Worker הזה בלבד. אם `neto-staging` עוד לא קיים, קודם יוצרים אותו ריק בלוח הבקרה.

## 3. GitHub (Settings)
**Environments.** בשלושתן, Deployment branches: רק `main`.

| סביבה | אישור ידני | סודות |
|---|---|---|
| `staging` | לא | `CLOUDFLARE_ACCOUNT_ID`, `CLOUDFLARE_API_TOKEN`, `STAGING_URL`, `SUPABASE_ACCESS_TOKEN`, `SUPABASE_DB_PASSWORD`, `SUPABASE_SECRET_KEY` |
| `pilot` | **כן** | `CLOUDFLARE_ACCOUNT_ID`, `CLOUDFLARE_API_TOKEN` |
| `pilot-db` | **כן** | `SUPABASE_ACCESS_TOKEN`, `SUPABASE_DB_PASSWORD` |

- אישור ידני הוא Required reviewers. **בלעדיו גרסה עולה בלי אישור.** לא מסמנים Prevent self-review, אחרת אי אפשר לאשר גרסה שהפעלתם בעצמכם.
- `SUPABASE_SECRET_KEY` הוא של פרויקט **הבדיקות** בלבד. מפתח ה-`secret` של הייצור לא נכנס ל-GitHub.
- **Secrets של המאגר:** `PILOT_URL`. הלוגים של מאגר ציבורי גלויים לכולם, ולכן הכתובת מוסתרת בהם.
- **Variables של המאגר:** `STAGING_URL`, `PILOT_URL`. הן בשביל הפקודות במחשב.
- **Rules:** ל-`main`, חובה PR וחובה `ci-ok`.

הכתובות תמיד בלי `/` בסוף.

## 4. פעם ראשונה
1. ממזגים את ה-PR שמביא את קובצי הפריסה. כפתור ההפעלה קיים ב-GitHub רק אחרי שהם ב-`main`. המיזוג לא מפרסם כלום.
2. `npm run preview -- --main --reset`.
3. עוברים על רשימת הבדיקות למטה.

## 5. יום המעבר
הפיילוט לא זמין עד סוף השלבים.
1. גיבוי של `neto-pilot`, ואז Pause. **לא מוחקים.**
2. יוצרים את `neto-prod` לפי סעיף 1, ומשלימים את הסודות של `pilot-db`.
3. PR עם הכתובת והמפתח של `neto-prod`, מיזוג, `npm run preview -- --main`, ואז `npm run release:pilot` ושני אישורים.
4. אדמין: ב-Authentication מוסיפים משתמש עם המייל שלכם וסיסמה חזקה, ומסמנים שהמייל מאושר. ב-SQL Editor, פעם אחת בלבד:
   ```sql
   select private.make_admin('name@example.com', 'השם שלי');
   ```
   זה החריג היחיד לכלל "בלי SQL ידני". בכניסה הראשונה ל-`/admin` מחברים אפליקציית אימות.
5. יוצרים חשבונות ב-`/admin`, עם **סיסמה אישית שונה לכל אחד**. מומלץ 12 תווים ומעלה: מי שמכיר את הכתובת ושם משתמש יכול לנסות לנחש. לקטינים צריך אישור הורה.
6. שחרור שני קטן, כדי לראות שההתקדמות נשמרת.

## לבדוק באתר הבדיקות לפני שמזמינים אנשים
- [ ] שני מכשירים, שיעור, וההתקדמות מופיעה בשניהם.
- [ ] גרסה חדשה עם שינוי טקסט עולה, וההתקדמות נשארת. גם אחרי חזרה לאחור ושדרוג שוב.
- [ ] שיעור בלי חיבור נשלח אחרי החיבור, ונספר פעם אחת.
- [ ] השבתה וניתוק עוצרים מיד משתמש מחובר.
- [ ] הסיסמה הישנה לא עובדת אחרי שהאדמין קבע חדשה.
- [ ] הרשמה עצמאית נדחית.
- [ ] אימות דו-שלבי ושחזור סיסמת אדמין עובדים.
- [ ] תקציב ותשובות בכלים לא מופיעים במכשיר השני.
- [ ] גיבוי, ובדיקה שלו עם `npm run accounts:verify`.
