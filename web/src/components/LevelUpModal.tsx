import { DECORATIONS } from "@estante/shared";
import { getDecorationAssetUrl } from "../utils/decorations";
import { Modal } from "./Modal";

interface LevelUpModalProps {
  newLevel: number;
  onClose: () => void;
  onGoToDecor: () => void;
}

export function LevelUpModal({ newLevel, onClose, onGoToDecor }: LevelUpModalProps) {
  const unlocked = DECORATIONS.find((item) => item.level === newLevel) ?? null;

  return (
    <Modal
      title={`Parabéns! Nível ${newLevel}`}
      onClose={onClose}
      showFloralDivider={false}
      className="level-up-modal"
    >
      <div className="level-up-body">
        <div className="level-up-badge-row">
          <div className="shelf-level-hex" aria-hidden="true">
            <span>{newLevel}</span>
          </div>
          <div>
            <p className="level-up-headline">
              <span className="level-up-indicator" aria-hidden="true" />
              <span>Você subiu para o Nível {newLevel}!</span>
            </p>
            <p className="level-up-sub">
              Cada página lida faz sua estante crescer um pouco mais.
            </p>
          </div>
        </div>

        {unlocked ? (
          <div className="editorial-panel level-up-unlock-card">
            <span className="eyebrow-slogan page-eyebrow">NOVA DECORAÇÃO DESBLOQUEADA</span>
            <div className="level-up-unlock-content">
              <img
                src={getDecorationAssetUrl(unlocked.asset)}
                alt={unlocked.name}
                className="level-up-unlock-img"
              />
              <div>
                <strong>{unlocked.name}</strong>
                {unlocked.description && <p>{unlocked.description}</p>}
              </div>
            </div>
          </div>
        ) : (
          <p className="meta-detail level-up-note">
            Continue lendo para desbloquear a próxima recompensa no Nível {newLevel + 1}.
          </p>
        )}
      </div>

      <div className="editorial-modal-footer">
        <button type="button" className="editorial-nav-btn" onClick={onClose}>
          Continuar lendo
        </button>

        {unlocked && (
          <button type="button" className="editorial-primary-btn" onClick={onGoToDecor}>
            <span>Ir para Decorar estante</span>
          </button>
        )}
      </div>
    </Modal>
  );
}
