"use client";

import { createContext, useContext } from "react";

export interface DrawerApi {
  openId: string | null;
  open: (id: string) => void;
  close: () => void;
}

export const DrawerContext = createContext<DrawerApi>({
  openId: null,
  open: () => undefined,
  close: () => undefined,
});

export function useDrawer(): DrawerApi {
  return useContext(DrawerContext);
}
