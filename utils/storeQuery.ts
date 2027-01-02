// * Firestore rejects a query whose `in` lists multiply to more than this
const MAX_QUERY_COMBINATIONS = 30;

// * too many cities × categories for one query → the caller filters the city
// * itself. Pure, so tests/unit can pin the limit.
export const shouldFilterCityInMemory = (
  cityCount: number,
  categoryCount: number,
) => cityCount * categoryCount > MAX_QUERY_COMBINATIONS;
