import * as THREE from 'three'
import {
  createBannerTexture,
  createChainLinkTexture,
  createCorrugatedTexture,
  createFlagTexture,
  createMenuBoardTexture,
  createSignTexture,
  createStripedTexture,
} from './textures'

/** Textured materials created once per mount and shared by all reused props. */
export interface EnvAssets {
  fenceFarLong: THREE.Material
  fenceFarEnd: THREE.Material
  fenceNearLong: THREE.Material
  fenceNearEnd: THREE.Material
  corrugatedGreen: THREE.Material
  corrugatedGray: THREE.Material
  awningGreen: THREE.Material
  awningCoral: THREE.Material
  awningOrange: THREE.Material
  awningBlue: THREE.Material
  parasol: THREE.Material
  banner: THREE.Material
  cafeSign: THREE.Material
  parkingSign: THREE.Material
  shopSign: THREE.Material
  shopSign2: THREE.Material
  phoSign: THREE.Material
  hairSign: THREE.Material
  teaSign: THREE.Material
  flag: THREE.Material
  menuBoard: THREE.Material
}

export function createEnvAssets(): EnvAssets {
  const chainLink = (rx: number, ry: number, opacity: number) =>
    new THREE.MeshBasicMaterial({
      map: createChainLinkTexture(rx, ry),
      transparent: true,
      opacity,
      side: THREE.DoubleSide,
      depthWrite: false,
    })

  const bannerTexture = createBannerTexture()

  const flagTexture = createFlagTexture()

  return {
    fenceFarLong: chainLink(62, 4, 0.6),
    fenceFarEnd: chainLink(42, 4, 0.6),
    fenceNearLong: chainLink(62, 2, 0.5),
    fenceNearEnd: chainLink(42, 2, 0.5),

    corrugatedGreen: new THREE.MeshStandardMaterial({
      map: createCorrugatedTexture('#2F7F6E', '#236155'),
      roughness: 0.72,
      metalness: 0.15,
    }),
    corrugatedGray: new THREE.MeshStandardMaterial({
      map: createCorrugatedTexture('#6A7178', '#50565D'),
      roughness: 0.75,
      metalness: 0.15,
    }),
    awningGreen: new THREE.MeshStandardMaterial({
      map: createStripedTexture('#3D8E6A', '#EFE6D2', 10, 1),
      roughness: 0.85,
      side: THREE.DoubleSide,
    }),
    awningCoral: new THREE.MeshStandardMaterial({
      map: createStripedTexture('#E36D52', '#F2E8D5', 7, 1),
      roughness: 0.85,
      side: THREE.DoubleSide,
    }),
    awningOrange: new THREE.MeshStandardMaterial({
      map: createStripedTexture('#E99B4D', '#F2E8D5', 6, 1),
      roughness: 0.85,
      side: THREE.DoubleSide,
    }),
    awningBlue: new THREE.MeshStandardMaterial({
      map: createStripedTexture('#3C79CC', '#F2E8D5', 6, 1),
      roughness: 0.85,
      side: THREE.DoubleSide,
    }),
    parasol: new THREE.MeshStandardMaterial({
      map: createStripedTexture('#3F7BD6', '#F4ECDB', 4, 1),
      roughness: 0.85,
      side: THREE.DoubleSide,
    }),
    banner: new THREE.MeshBasicMaterial({ map: bannerTexture }),
    cafeSign: new THREE.MeshBasicMaterial({
      map: createSignTexture(['CÀ PHÊ – GIẢI KHÁT'], '#F5E7C9', ['#1D2A46'], {
        width: 512,
        height: 112,
        fontSizes: [46],
        border: '#1D2A46',
        borderWidth: 4,
      }),
    }),
    parkingSign: new THREE.MeshBasicMaterial({
      map: createSignTexture(['GIỮ XE'], '#F4EFE2', ['#C7322A'], {
        width: 384,
        height: 144,
        fontSizes: [82],
        border: '#C7322A',
        borderWidth: 9,
      }),
    }),
    shopSign: new THREE.MeshBasicMaterial({
      map: createSignTexture(['TẠP HÓA'], '#2F6FB2', ['#F5EAD2'], {
        width: 384,
        height: 104,
        fontSizes: [56],
        border: '#F2E8D5',
        borderWidth: 4,
      }),
    }),
    shopSign2: new THREE.MeshBasicMaterial({
      map: createSignTexture(['SỬA XE'], '#E3B448', ['#1D2A46'], {
        width: 384,
        height: 104,
        fontSizes: [56],
        border: '#1D2A46',
        borderWidth: 4,
      }),
    }),
    phoSign: new THREE.MeshBasicMaterial({
      map: createSignTexture(['PHỞ BÒ – BÚN'], '#7A2E2A', ['#F7E7C6'], {
        width: 512,
        height: 104,
        fontSizes: [50],
        border: '#F2C14E',
        borderWidth: 4,
      }),
    }),
    hairSign: new THREE.MeshBasicMaterial({
      map: createSignTexture(['HỚT TÓC'], '#F2E8D5', ['#1E3A5F'], {
        width: 384,
        height: 104,
        fontSizes: [56],
        border: '#C7322A',
        borderWidth: 5,
      }),
    }),
    teaSign: new THREE.MeshBasicMaterial({
      map: createSignTexture(['TRÀ SỮA'], '#2F7F6E', ['#F7E7C6'], {
        width: 384,
        height: 104,
        fontSizes: [56],
        border: '#F2E8D5',
        borderWidth: 4,
      }),
    }),
    flag: new THREE.MeshStandardMaterial({
      map: flagTexture,
      roughness: 0.85,
      side: THREE.DoubleSide,
      emissive: '#ffffff',
      emissiveMap: flagTexture,
      emissiveIntensity: 0.22,
    }),
    menuBoard: new THREE.MeshBasicMaterial({ map: createMenuBoardTexture(), side: THREE.DoubleSide }),
  }
}
