// Purpose: Provides a reusable heading and empty-state layout for placeholder pages.
import './PageLayout.css'

export default function PageLayout({ title, description, section, emptyText }) {
  return (
    <div className="page">
      <div className="eyebrow">TRACE / WORKSPACE</div>
      <h1>{title}</h1>
      <p className="page-description">{description}</p>
      <section className="empty-card">
        <h2>{section}</h2>
        <p>{emptyText}</p>
      </section>
    </div>
  )
}
