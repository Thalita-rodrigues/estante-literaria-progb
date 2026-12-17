import { formatNumber, type Profile } from "@estante/shared";

export function StatsStrip({ profile }: { profile: Profile }) {
  return (
    <div className="editorial-panel stats-strip" aria-label="Resumo de leitura">
      <div className="stats-strip-item">
        <span className="stat-dot is-green" aria-hidden="true" />
        <strong>{formatNumber(profile.totalPages)}</strong>
        <span>páginas lidas</span>
      </div>

      <span className="stats-strip-divider" aria-hidden="true" />

      <div className="stats-strip-item">
        <span className="stat-dot is-pink" aria-hidden="true" />
        <strong>{formatNumber(profile.totalBooks)}</strong>
        <span>livros na estante</span>
      </div>

      <span className="stats-strip-divider" aria-hidden="true" />

      <div className="stats-strip-item">
        <span className="stat-dot is-indigo" aria-hidden="true" />
        <strong>{formatNumber(profile.finishedBooks)}</strong>
        <span>leituras concluídas</span>
      </div>

      <span className="stats-strip-divider" aria-hidden="true" />

      <div className="stats-strip-level">
        <div className="shelf-level-hex is-small" aria-hidden="true">
          <span>{profile.level}</span>
        </div>
        <div className="stats-strip-level-meta">
          <div className="stats-strip-level-top">
            <strong>Nível {profile.level}</strong>
            <span className="meta-detail">
              Mais {formatNumber(profile.pagesToNext)} pág.
            </span>
          </div>
          <div className="editorial-progress-track">
            <div
              className="editorial-progress-fill"
              style={{ width: `${profile.percent}%` }}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
