import { useSyncExternalStore } from "react";

const never = () => () => {};

/** False on the server and for the first browser draw, so both match. */
export const useMounted = () => useSyncExternalStore(never, () => true, () => false);
