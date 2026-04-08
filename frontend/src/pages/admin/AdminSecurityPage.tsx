export const AdminSecurityPage = () => {
  return (
    <section className="admin-section-page">
      <header className="admin-section-page__header">
        <h2>Security Center</h2>
        <p>Quan ly bao mat he thong, OTP, session policy, va xu ly canh bao uu tien cao.</p>
      </header>
      <div className="admin-section-page__cards">
        <article className="admin-section-page__card">
          <h3>Critical alerts</h3>
          <p>1 canh bao muc critical can phan hoi ngay.</p>
        </article>
        <article className="admin-section-page__card">
          <h3>Token rotation</h3>
          <p>5 project token can rotate trong 48 gio toi.</p>
        </article>
      </div>
    </section>
  );
};
