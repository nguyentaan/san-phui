import { Card } from './Card'
import { GEO, MAT } from './materials'
import { SIGN } from './paint'
import { PlasticStool, PlasticTable } from './PlasticFurniture'
import { signPlane } from './signs'

/** A bánh mì cart: painted glass case, a steaming pot, a striped awning and low stools. The seller is in `Supporters`. */
export function FoodCart({ position }: { position: [number, number, number] }) {
  return (
    <group position={position} scale={1.12} name="food-cart">
      {/* wheels */}
      {[-0.82, 0.82].map(x => (
        <group key={x} position={[x, 0.3, 0.42]} rotation={[Math.PI / 2, 0, 0]}>
          <mesh geometry={GEO.cyl} material={MAT.tire} scale={[0.3, 0.09, 0.3]} castShadow />
          <mesh geometry={GEO.cyl} material={MAT.chrome} scale={[0.13, 0.11, 0.13]} />
        </group>
      ))}
      {/* body with its painted panel */}
      <mesh geometry={GEO.box} material={MAT.cartBody} position={[0, 0.7, 0]} scale={[2.2, 0.72, 0.9]} castShadow />
      <mesh geometry={signPlane('cartPanel')} material={SIGN} position={[0, 0.7, 0.458]} scale={[2.1, 0.62, 1]} />
      <mesh geometry={GEO.box} material={MAT.woodLight} position={[0, 1.09, 0]} scale={[2.34, 0.07, 1.0]} castShadow />
      {/* glass case of loaves */}
      <mesh geometry={GEO.box} material={MAT.chrome} position={[-0.3, 1.46, 0]} scale={[1.34, 0.68, 0.5]} castShadow />
      <mesh geometry={signPlane('glass')} material={SIGN} position={[-0.3, 1.46, 0.262]} scale={[1.3, 0.64, 1]} />
      {/* the pot and its lid, steaming */}
      <mesh geometry={GEO.cyl} material={MAT.tankSteel} position={[0.75, 1.36, 0.05]} scale={[0.3, 0.48, 0.3]} castShadow />
      <mesh geometry={GEO.cyl} material={MAT.steel} position={[0.75, 1.63, 0.05]} scale={[0.33, 0.07, 0.33]} />
      <mesh geometry={GEO.ico} material={MAT.steelDark} position={[0.75, 1.7, 0.05]} scale={[0.06, 0.06, 0.06]} />
      {/* posts, awning and the name board above it */}
      {[-1.08, 1.08].map(x => <mesh key={x} geometry={GEO.cylLow} material={MAT.steelDark} position={[x, 1.75, 0.3]} scale={[0.035, 1.35, 0.035]} />)}
      <Card cell="awnCoral" position={[0, 2.42, 0.02]} rotation={[-1.2, 0, 0]} width={2.55} height={1.15} shadow />
      <Card cell="awnCoral" position={[0, 2.14, 0.57]} width={2.55} height={0.28} />
      <mesh geometry={GEO.box} material={MAT.trimDark} position={[0, 2.95, 0.02]} scale={[2.5, 0.68, 0.08]} castShadow />
      <mesh geometry={signPlane('cart')} material={SIGN} position={[0, 2.95, 0.07]} scale={[2.44, 0.62, 1]} />
      {/* a low table and stools for customers */}
      <PlasticTable position={[-1.75, 0, 0.95]} color="red" radius={0.28} height={0.42} />
      <PlasticStool position={[1.55, 0, 0.9]} color="blue" rotation={0.4} />
      <PlasticStool position={[1.95, 0, 0.55]} color="red" rotation={-0.2} />
    </group>
  )
}
