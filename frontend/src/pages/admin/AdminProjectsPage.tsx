export const AdminProjectsPage = () => {
  return (
    <section className="admin-section-page">
      <header className="admin-section-page__header">
        <h2>Project Governance</h2>
        <p>Theo doi cac du an quan trong, yeu cau duyet, va tinh trang quan tri toan he thong.</p>
      </header>
      <div className="admin-section-page__cards">
        <article className="admin-section-page__card">
          <h3>High-risk projects</h3>
          <p>3 du an can theo doi sat do canh bao bao mat.</p>
        </article>
        <article className="admin-section-page__card">
          <h3>Pending ownership transfer</h3>
          <p>2 thay doi owner dang cho phe duyet.</p>
        </article>
      </div>
    </section>
  );
};
