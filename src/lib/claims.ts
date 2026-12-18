/* Marketing claims used across the Solutions pages — change a number HERE and
   every page that imports it updates. Values are the ones already used most
   across the site (product pages, FAQs, guides): time recovered per machine
   (85% CubeOne, 95% CubeTen, 85% CubeFlex), up to 40% more consistent data,
   and a 12–24 month payback.
   NOTE: the Solutions content doc currently quotes only the 85% (CubeOne, from
   the automation white paper) and the 40% (CubeOne comparative study); the
   per-machine and payback figures stay available here for the other pages. */
export const CLAIMS = {
  timeRecovered: { cubeone: 85, cubeten: 95, cubeflex: 85 },
  consistencyGain: 40,
  paybackMonths: '12–24',
} as const;

export const pct = (n: number) => `${n}%`;
