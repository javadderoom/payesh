// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import {
  GenderBadge,
  PoolBadge,
  TeachingTrackBadge,
  TierBadge,
} from "@/components/staffing/match-badges";
import {
  DISCIPLINE_TIER_LABELS,
  GENDER_MATCH_LABELS,
  POOL_SOURCE_LABELS,
} from "@/modules/staffing/matcher";

afterEach(cleanup);

describe("shared staffing match badges", () => {
  it("renders discipline tier labels for all tiers", () => {
    const tiers = ["direct", "qualified", "historical", "unrelated"] as const;
    render(
      <div>
        {tiers.map((tier) => (
          <TierBadge key={tier} tier={tier} />
        ))}
      </div>
    );

    for (const tier of tiers) {
      expect(screen.getByText(DISCIPLINE_TIER_LABELS[tier])).toBeTruthy();
    }
  });

  it("renders gender match labels including mismatch", () => {
    render(
      <div>
        <GenderBadge level="exact" />
        <GenderBadge level="compatible" />
        <GenderBadge level="mismatch" />
      </div>
    );

    expect(screen.getByText(GENDER_MATCH_LABELS.exact)).toBeTruthy();
    expect(screen.getByText(GENDER_MATCH_LABELS.compatible)).toBeTruthy();
    expect(screen.getByText(GENDER_MATCH_LABELS.mismatch)).toBeTruthy();
  });

  it("renders pool badge for manual/auto and nothing for none", () => {
    const { container } = render(
      <div>
        <PoolBadge source="none" />
        <PoolBadge source="manual" />
        <PoolBadge source="auto" />
      </div>
    );

    expect(screen.getByText(POOL_SOURCE_LABELS.manual)).toBeTruthy();
    expect(screen.getByText(POOL_SOURCE_LABELS.auto)).toBeTruthy();
    expect(container.querySelectorAll("span")).toHaveLength(2);
  });

  it("renders vocational teaching track badge for exact/mismatch and hides for general", () => {
    const { container } = render(
      <div>
        <TeachingTrackBadge
          level="compatible"
          slotTrack="general"
          candidateTrack="general"
        />
        <TeachingTrackBadge
          level="exact"
          slotTrack="honaramooz"
          candidateTrack="honaramooz"
        />
        <TeachingTrackBadge
          level="mismatch"
          slotTrack="ostadkar"
          candidateTrack="honaramooz"
        />
      </div>
    );

    expect(screen.getByText("رده منطبق: هنرآموز")).toBeTruthy();
    expect(screen.getByText("عدم تطابق رده (هنرآموز ≠ استادکار)")).toBeTruthy();
    expect(container.querySelectorAll("span")).toHaveLength(2);
  });
});
