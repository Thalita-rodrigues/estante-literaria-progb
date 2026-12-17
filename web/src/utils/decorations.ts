import { assets } from "../assets";

const ASSET_MAP: Record<string, string> = {
  "unlockable-suculenta-vaso-rosa.webp": assets.unlockables.suculentaVasoRosa,
  "unlockable-xicara-floral-pires.webp": assets.unlockables.xicaraFloralPires,
  "unlockable-vela-pote-ambar.webp": assets.unlockables.velaPoteAmbar,
  "unlockable-gatinho-tricolor-dormindo.webp": assets.unlockables.gatinhoTricolorDormindo,
  "unlockable-vaso-azul-buque.webp": assets.unlockables.vasoAzulBuque,
  "unlockable-luminaria-tiffany.webp": assets.unlockables.luminariaTiffany,
  "unlockable-globo-terrestre.webp": assets.unlockables.globoTerrestre,
  "unlockable-luminaria-lua-crescente.webp": assets.unlockables.luminariaLuaCrescente,
  "unlockable-pocao-dourada.webp": assets.unlockables.pocaoDourada,
  "unlockable-lampiao-antigo.webp": assets.unlockables.lampiaoAntigo,
  "unlockable-ampulheta.webp": assets.unlockables.ampulheta,
  "unlockable-bussola-antiga.webp": assets.unlockables.bussolaAntiga,
  "unlockable-passarinho-decorativo.webp": assets.unlockables.passarinhoDecorativo,
  "unlockable-pena-e-tinteiro.webp": assets.unlockables.penaETinteiro,
  "unlockable-cesta-de-cartas.webp": assets.unlockables.cestaDeCartas,
  "unlockable-colar-pingente-azul.webp": assets.unlockables.colarPingenteAzul,
  "unlockable-caixa-musical-floral-verde.webp": assets.unlockables.caixaMusicalFloralVerde,
  "unlockable-caixa-musical-bailarina.webp": assets.unlockables.caixaMusicalBailarina,
};

export function getDecorationAssetUrl(assetFilename: string): string {
  return ASSET_MAP[assetFilename] ?? assets.unlockables.suculentaVasoRosa;
}
