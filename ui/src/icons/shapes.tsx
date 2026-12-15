// Shape-picker glyphs built from @gravity-ui/icons.

import { Square, Shapes4, Star, CardHeart, Circle, TriangleUp, Diamond, Rectangles4, TrapezoidUpLineVertical, Pill, SquareFill, PlusShape, ArrowUp, Thunderbolt, Droplet, Moon, Gear, ChevronUpWide, Shapes3, Shield, Tag, SquareDashed, Bookmark } from "@gravity-ui/icons";
import type { ShapeKind } from "../lib/shapeOps";
import type { IconType } from "./iconTypes";

const SHAPES: Record<ShapeKind, IconType> = {
  rect: Square,
  polygon: Shapes4,
  star: Star,
  heart: CardHeart,
  ellipse: Circle,
  triangle: TriangleUp,
  diamond: Diamond,
  parallelogram: Rectangles4,
  trapezoid: TrapezoidUpLineVertical,
  capsule: Pill,
  arch: Square,
  squircle: SquareFill,
  cross: PlusShape,
  arrow: ArrowUp,
  lightning: Thunderbolt,
  teardrop: Droplet,
  moon: Moon,
  gear: Gear,
  chevron: ChevronUpWide,
  leaf: Shapes3,
  shield: Shield,
  tag: Tag,
  plaque: SquareDashed,
  banner: Bookmark,
  flower: Shapes4,
};

/** The drawing of one shape, at icon size. */
export function ShapeGlyph({ kind, size = 18 }: { kind: ShapeKind; size?: number }) {
  const Icon = SHAPES[kind];
  return <Icon width={size} height={size} aria-hidden="true" />;
}
