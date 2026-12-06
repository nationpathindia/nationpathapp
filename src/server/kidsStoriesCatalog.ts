import type { KidsLessonModule } from "../shared/types";
import { buildStoryModule, PART1_SPECS, type RawKidsStorySpec } from "./kidsStoriesCatalogPart1";
import { PART2_SPECS } from "./kidsStoriesCatalogPart2";
import { PART3_SPECS } from "./kidsStoriesCatalogPart3";
import { PART4_SPECS } from "./kidsStoriesCatalogPart4";

const ALL_EXTRA_SPECS: RawKidsStorySpec[] = [
  ...PART1_SPECS,
  ...PART2_SPECS,
  ...PART3_SPECS,
  ...PART4_SPECS,
];

export const EXTRA_KIDS_STORIES: KidsLessonModule[] = ALL_EXTRA_SPECS.map((spec, idx) =>
  buildStoryModule(spec, idx)
);
