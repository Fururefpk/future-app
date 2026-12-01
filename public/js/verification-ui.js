'use strict';
window.FPH = window.FPH || {};

window.FPH.verificationUI = (() => {
  function render(container) {
    FPH.settingsUI.showTab('verification');
  }

  // Pull the latest user (verification flags) from the server into the session
  async function refresh() {
    try {
      const d = await FPH.auth.getMe();
      const u = d?.data?.user;
      if (u) FPH.storage.Session.patch({ user: u });
    } catch (_) { /* keep the cached user */ }
    FPH.dashboard.invalidate('settings');
    FPH.dashboardUI.updateVerificationBadge?.();
    if (FPH.dashboard.getCurrentTab() === 'settings') FPH.dashboardUI.openVerification();
  }

  async function submitGhanaCard() {
    const number = document.getElementById('ghanaCardNumberInline')?.value?.trim();
    const name   = document.getElementById('ghanaCardNameInline')?.value?.trim();
    const file   = document.getElementById('ghanaCardImage')?.files?.[0];
    const { valid, errors } = FPH.validation.validate(
      { ghanaCardNumber: number, ghanaCardName: name },
      FPH.validation.schemas.ghanaCard
    );
    if (!valid) { FPH.toast.error(Object.values(errors)[0]); return; }
    try {
      await FPH.verification.submitGhanaCard({ number, name, imageFile: file });
      FPH.toast.success('Ghana Card submitted for review. You will be notified within 24-48 hours.', 'Submitted');
      await refresh();
    } catch (e) { FPH.toast.error(e.message); }
  }

  return { render, submitGhanaCard, refresh };
})();