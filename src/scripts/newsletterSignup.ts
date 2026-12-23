// Shared behaviour for every newsletter signup form (homepage hero, match
// pages). A form needs data-signup="<where>" (sent to GA4 as the sign_up
// method) and a [data-signup-status] element in the same parent element.
// Without JavaScript the form still posts and the server redirects.

const messages: Record<string, string> = {
  email: "That email address does not look right. Please check it and try again.",
  consent: "Please tick the box to say you're happy to get our emails.",
  busy: "Lots of signups right now. Please try again in a minute.",
  failed: "Something went wrong. Please try again.",
  unavailable: "Signups are paused for a moment. Please try again later.",
  invalid: "Something went wrong. Please try again.",
};

const THANKS = "/thanks-signing-football-tips-newsletter/";

export function wireSignupForms() {
  const flag = new URLSearchParams(location.search).get("signup");
  document.querySelectorAll<HTMLFormElement>("form[data-signup]").forEach((form) => {
    if (form.dataset.wired) return;
    form.dataset.wired = "1";
    const status = form.parentElement?.querySelector<HTMLElement>("[data-signup-status]") ?? null;
    const show = (text: string, state: string) => {
      if (!status) return;
      status.textContent = text;
      status.dataset.state = state;
    };
    if (flag && form.id === "newsletter") show(messages[flag] ?? messages.failed, "error");

    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      const button = form.querySelector("button");
      if (button) button.disabled = true;
      show("Signing you up...", "busy");
      try {
        const res = await fetch(form.action, {
          method: "POST",
          headers: { Accept: "application/json" },
          body: new FormData(form),
        });
        const data = await res.json().catch(() => ({ ok: false, error: "failed" }));
        if (data.ok) {
          form.reset();
          (window as any).gtag?.("event", "sign_up", { method: form.dataset.signup || "newsletter" });
          if (data.confirm) {
            // Previously unsubscribed: SendFox has emailed them to confirm.
            show("Nearly there. Check your inbox and confirm to start getting our tips.", "done");
          } else {
            show("You're in. Taking you to today's bet...", "done");
            const next = typeof data.next === "string" && data.next.startsWith(THANKS) ? data.next : THANKS;
            setTimeout(() => location.assign(next), 400);
          }
        } else {
          show(messages[data.error] ?? messages.failed, "error");
        }
      } catch {
        show(messages.failed, "error");
      } finally {
        if (button) button.disabled = false;
      }
    });
  });
}
