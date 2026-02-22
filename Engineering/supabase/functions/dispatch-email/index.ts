// @ts-ignore
import "jsr:@supabase/functions-js/edge-runtime.d.ts";

// Provide minimal Deno ambient typings to fix TypeScript linting in VS Code
declare const Deno: {
    env: { get(key: string): string | undefined };
    serve: (handler: (req: Request) => Promise<Response> | Response) => void;
};

const RESEND_API_KEY = Deno.env.get("RESEND_API_KEY");

Deno.serve(async (req: Request) => {
    if (req.method !== "POST") {
        return new Response(JSON.stringify({ error: "Method not allowed" }), { status: 405 });
    }

    try {
        const { note_id, email_id, digest_payload } = await req.json();

        if (!email_id || !digest_payload) {
            return new Response(JSON.stringify({ error: "Missing required fields: email_id, digest_payload" }), { status: 400 });
        }

        if (!RESEND_API_KEY) {
            return new Response(JSON.stringify({ error: "RESEND_API_KEY not configured on server" }), { status: 500 });
        }

        const emailResponse = await fetch("https://api.resend.com/emails", {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                Authorization: `Bearer ${RESEND_API_KEY}`,
            },
            body: JSON.stringify({
                from: "StickyAI <noreply@aiskillup.pro>",
                to: [email_id],
                subject: `StickyAI Digest — Note Update (${note_id || "General"})`,
                html: `
          <div style="font-family: Inter, sans-serif; max-width: 600px; margin: 0 auto; padding: 24px;">
            <h2 style="color: #1e293b;">📝 Sticky AI Update</h2>
            <div style="background: #fef08a; border-radius: 12px; padding: 16px; margin: 16px 0;">
              <pre style="white-space: pre-wrap; font-family: inherit; margin: 0;">${digest_payload}</pre>
            </div>
            <p style="color: #64748b; font-size: 12px;">
              This email was dispatched automatically by your StickyAI workspace.
            </p>
          </div>
        `,
            }),
        });

        if (!emailResponse.ok) {
            const errBody = await emailResponse.text();
            return new Response(JSON.stringify({ error: "Resend API failed", details: errBody }), { status: 502 });
        }

        const result = await emailResponse.json();
        return new Response(JSON.stringify({ success: true, id: result.id }), { status: 200 });

    } catch (err) {
        return new Response(JSON.stringify({ error: "Server error", details: String(err) }), { status: 500 });
    }
});
