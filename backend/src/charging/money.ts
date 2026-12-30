/** All money is in whole paise and all energy in whole watt-hours, so nothing is lost to decimals. */
export const GST_PERCENT = 18;

export interface Bill { energyPaise: number; gstPaise: number; totalPaise: number }

/** The driver never pays more than the amount they agreed to hold. */
export function bill(wh: number, paisePerKwh: number, holdPaise: number): Bill {
  const energy = Math.round((wh * paisePerKwh) / 1000);
  const gst = Math.round((energy * GST_PERCENT) / 100);
  if (energy + gst <= holdPaise) return { energyPaise: energy, gstPaise: gst, totalPaise: energy + gst };
  const capped = Math.round((holdPaise * 100) / (100 + GST_PERCENT));
  return { energyPaise: capped, gstPaise: holdPaise - capped, totalPaise: holdPaise };
}

/** The most energy a held amount can pay for. */
export function whFor(holdPaise: number, paisePerKwh: number): number {
  return Math.floor((holdPaise * 100 * 1000) / ((100 + GST_PERCENT) * paisePerKwh));
}
