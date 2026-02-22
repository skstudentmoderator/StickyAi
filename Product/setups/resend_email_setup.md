# Resend Email API Routing Chronology

## 2026-02-22T19:25:00+05:30 - Integration of aiskillup.pro Sending Domain (Phase 4 Notification Layer)

**Description:**
Configuring the external Resend API and hooking it into the Supabase Edge Function to safely dispatch user digest payloads under the `aiskillup.pro` domain without exposing API keys.

**Execution Plan (Dependency 2: DNS Propagations):**
1. In the Resend Dashboard, navigate to "Domains" and add `aiskillup.pro`.
2. Add the provided DNS TXT/MX records to your domain registrar (e.g., GoDaddy, Namecheap, Route53, Cloudflare) for `aiskillup.pro`.
3. Wait for DNS propagation, then click "Verify" in Resend.
4. Generate a new restricted API Key in Resend with active sending privileges.
5. Inject the Resend API Key directly into the Supabase Edge Function environment variables, securing the integration:

```bash
cd Engineering
supabase secrets set RESEND_API_KEY=re_your_api_key_here
```
