export const AdminSettingsPage = () => {
  return (
    <section className="admin-section-page">
      <header className="admin-section-page__header">
        <h2>Admin Settings</h2>
        <p>Cau hinh policy toan he thong cho thong bao, bao mat, va quy trinh phe duyet.</p>
      </header>
      <div className="admin-section-page__cards">
        <article className="admin-section-page__card">
          <h3>Policy profiles</h3>
          <p>3 mau policy dang duoc su dung cho cac nhom du an.</p>
        </article>
        <article className="admin-section-page__card">
          <h3>Automation rules</h3>
          <p>11 rule dang hoat dong cho nhac han va canh bao.</p>
        </article>
      </div>
    </section>
  );
};
