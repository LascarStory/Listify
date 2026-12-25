import type { Snapshot } from "./snapshot";

/** Test data: a three-person trip owned by "ann", seen by `me`. */
export const IDS = {
  trip: "00000000-0000-4000-8000-000000000001",
  ann: "00000000-0000-4000-8000-00000000000a",
  ben: "00000000-0000-4000-8000-00000000000b",
  cho: "00000000-0000-4000-8000-00000000000c",
  item: "00000000-0000-4000-8000-0000000000e1",
  expense: "00000000-0000-4000-8000-0000000000f1",
  plan: "00000000-0000-4000-8000-0000000000c1",
  payment: "00000000-0000-4000-8000-0000000000d1",
  other: "00000000-0000-4000-8000-0000000000ff",
} as const;

export function tripSnapshot(me: "ann" | "ben" = "ben", version = 1): Snapshot {
  return {
    trip: {
      id: IDS.trip,
      name: "Jeju",
      startDate: "2027-01-03",
      endDate: "2027-01-05",
      currency: "KRW",
      version,
      shareToken: me === "ann" ? "share-token" : null,
    },
    me: { memberId: IDS[me], role: me === "ann" ? "owner" : "member", hasAccount: me === "ann" },
    features: { aiDraft: false },
    members: [
      { id: IDS.ann, nickname: "Ann", role: "owner", removed: false },
      { id: IDS.ben, nickname: "Ben", role: "member", removed: false },
      { id: IDS.cho, nickname: "Cho", role: "member", removed: false },
    ],
    items: [
      {
        id: IDS.item,
        text: "Passport",
        date: null,
        kind: "each",
        assigneeId: null,
        createdBy: IDS.ann,
        checkedBy: [IDS.ann],
      },
    ],
    plans: [
      {
        id: IDS.plan,
        date: "2027-01-03",
        time: "14:30",
        title: "Pick up the car",
        place: "Jeju Airport",
        note: null,
        createdBy: IDS.ann,
      },
    ],
    expenses: [
      {
        id: IDS.expense,
        label: "Hotel",
        amount: 9000,
        payerId: IDS.ann,
        spentOn: "2027-01-01",
        split: { mode: "equal", memberIds: [IDS.ann, IDS.ben, IDS.cho] },
        shares: [
          { memberId: IDS.ann, amount: 3000 },
          { memberId: IDS.ben, amount: 3000 },
          { memberId: IDS.cho, amount: 3000 },
        ],
        createdBy: IDS.ann,
        createdAt: "2027-01-01T00:00:00.000Z",
      },
    ],
    payments: [],
    activity: [],
  };
}
