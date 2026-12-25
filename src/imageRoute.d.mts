export const planNotice: string;
export function imageRoute(
  base: string,
  model: string,
  key?: string,
): {
  url: string;
  modelsUrl: string;
  plan: boolean;
  native: boolean;
  issue: string;
};
