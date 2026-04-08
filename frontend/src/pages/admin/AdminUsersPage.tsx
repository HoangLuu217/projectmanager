export const AdminUsersPage = () => {
  return (
    <section className="admin-section-page">
      <header className="admin-section-page__header">
        <h2>User Access Management</h2>
        <p>Quan ly tai khoan, vai tro, va luong phe duyet de bao dam dung quyen truy cap.</p>
      </header>
      <div className="admin-section-page__cards">
        <article className="admin-section-page__card">
          <h3>Pending approvals</h3>
          <p>8 yeu cau doi role dang cho xac nhan.</p>
        </article>
        <article className="admin-section-page__card">
          <h3>Admin accounts</h3>
          <p>4 tai khoan admin dang hoat dong.</p>
        </article>
      </div>
    </section>
  );
};
