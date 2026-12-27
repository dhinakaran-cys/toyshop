# Toy shop (JavaScript + CSS + Supabase)

1. Create a project at supabase.com.
2. SQL Editor: paste all of setup.sql and press Run (once).
3. Authentication > Users > Add user (your email and a strong password, auto-confirm).
4. SQL Editor, with your email:
   insert into admins select id from auth.users where email='you@example.com';
5. Put your Project URL, anon key, shop name and UPI ID in config.js.
6. Test: in this folder run `python -m http.server 8000`, open http://localhost:8000
7. Go online: drag this folder into Netlify Drop (app.netlify.com/drop), or use Vercel or GitHub Pages.

Staff page: admin.html

Notes: prices are treated as tax-inclusive (no separate GST lines). UPI payments are
confirmed by you in your bank app. Anyone can place a cash on delivery order, so
phone to confirm before sending; Cancel returns the stock.
