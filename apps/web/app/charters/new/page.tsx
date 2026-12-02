"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useAccount, useConnect } from "wagmi";
import { pctToTicks, alignDown, alignUp } from "@leadline/sdk";
import { useCreateCharter } from "../../../lib/useCreateCharter";
import { Nav } from "../../../components/Nav";
import { useDemoStore } from "../../../lib/demo";
import { Sounder } from "../[id]/Sounder";
import { CHAIN_ID } from "../../../lib/chain";

const TICK_SPACING = 60;

/** Initial range: the band, widened out to the pool's tick spacing (same maths handleCreate sends). */
function rangeFor(bandPercent: string) {
  const bandTicks = Math.abs(pctToTicks(Number(bandPercent) || 0));
  return { bandTicks, tickLower: alignDown(-bandTicks, TICK_SPACING), tickUpper: alignUp(bandTicks, TICK_SPACING) };
}

/** A tick offset from the current price, as a signed percentage. */
function tickPct(ticks: number): string {
  const pct = (Math.pow(1.0001, ticks) - 1) * 100;
  return `${pct >= 0 ? "+" : "−"}${Math.abs(pct).toFixed(2)}%`;
}

export default function NewCharterPage() {
  const router = useRouter();
  const { isConnected } = useAccount();
  const { connect, connectors } = useConnect();
  const { create, step, charterId, error } = useCreateCharter(CHAIN_ID);
  const { demoMode } = useDemoStore();

  const [formData, setFormData] = useState({
    poolId: "TIDE/USDC",
    tide: "1000",
    usdc: "100000",
    bandPercent: "2",
    targetDepth: "25000",
    epochLength: "120",
    numEpochs: "30",
    graceSeconds: "45",
    uptimeTarget: "90",
    retainer: "500",
    marketMaker: "",
    understudy: "",
  });

  const isBusy = step === "approve0" || step === "approve1" || step === "create";

  async function handleCreate() {
    const { bandTicks, tickLower, tickUpper } = rangeFor(formData.bandPercent);

    await create({
      tideAmountHuman: formData.tide,
      usdcAmountHuman: formData.usdc,
      tickLower,
      tickUpper,
      bandTicks,
      minWidth: TICK_SPACING * 2,
      maxWidth: bandTicks * 20,
      fallbackHalfWidth: bandTicks * 6,
      targetDepthUsdcHuman: formData.targetDepth,
      uptimeBps: Math.round(Number(formData.uptimeTarget) * 100),
      epochLength: Number(formData.epochLength),
      graceSeconds: Number(formData.graceSeconds),
      numEpochs: Number(formData.numEpochs),
      retainerPerEpochUsdcHuman: formData.retainer,
      marketMaker: formData.marketMaker as `0x${string}`,
      understudy:
        (formData.understudy || "0x0000000000000000000000000000000000000000") as `0x${string}`,
    });
  }

  useEffect(() => {
    if (step === "done" && charterId !== null) {
      router.push(`/charters/${charterId}`);
    }
  }, [step, charterId, router]);

  const { bandTicks, tickLower, tickUpper } = rangeFor(formData.bandPercent);
  // Preview depth: the shaded water is the mandate itself, the target on each side.
  const target = BigInt(Math.max(Math.round(Number(formData.targetDepth) || 0), 0));

  return (
    <div className="composer-page">
      <Nav />

      <div className="max-w-6xl mx-auto px-6 py-8">
        <h1 className="text-4xl font-bold mb-2">Write a charter</h1>
        <p className="text-muted mb-8 max-w-2xl">
          Set the depth the market maker owes you, how it&rsquo;s paid and who steps in if it goes dark. The pool
          enforces every term.
        </p>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-10">
          {/* Form */}
          <div className="space-y-8">
            <section>
              <h2 className="text-lg font-semibold mb-4">Pool and inventory</h2>
              <div className="space-y-4">
                <div>
                  <label className="text-sm text-muted block mb-2">Pool</label>
                  <select className="w-full px-4 py-2.5 border border-rule rounded-xl bg-paper text-survey">
                    <option>TIDE / USDC</option>
                  </select>
                </div>
                <div>
                  <label className="text-sm text-muted block mb-2">TIDE amount</label>
                  <input
                    type="number"
                    className="w-full px-4 py-2.5 border border-rule rounded-xl bg-paper text-survey"
                    value={formData.tide}
                    onChange={(e) => setFormData({ ...formData, tide: e.target.value })}
                  />
                </div>
                <div>
                  <label className="text-sm text-muted block mb-2">USDC amount</label>
                  <input
                    type="number"
                    className="w-full px-4 py-2.5 border border-rule rounded-xl bg-paper text-survey"
                    value={formData.usdc}
                    onChange={(e) => setFormData({ ...formData, usdc: e.target.value })}
                  />
                </div>
              </div>
            </section>

            <section>
              <h2 className="text-lg font-semibold mb-4">Depth terms</h2>
              <div className="space-y-4">
                <div>
                  <label className="text-sm text-muted block mb-2">Band width (±%)</label>
                  <input
                    type="range"
                    min="0.5"
                    max="10"
                    step="0.5"
                    className="w-full"
                    value={formData.bandPercent}
                    onChange={(e) => setFormData({ ...formData, bandPercent: e.target.value })}
                  />
                  <div className="text-sm text-muted mt-2">±{formData.bandPercent}% (≈ {bandTicks} ticks)</div>
                </div>
                <div>
                  <label className="text-sm text-muted block mb-2">Target depth per side (USDC)</label>
                  <input
                    type="number"
                    className="w-full px-4 py-2.5 border border-rule rounded-xl bg-paper text-survey"
                    value={formData.targetDepth}
                    onChange={(e) => setFormData({ ...formData, targetDepth: e.target.value })}
                  />
                </div>
              </div>
            </section>

            <section>
              <h2 className="text-lg font-semibold mb-4">Time terms</h2>
              <div className="space-y-4">
                <div>
                  <label className="text-sm text-muted block mb-2">Epoch length (seconds)</label>
                  <input
                    type="number"
                    className="w-full px-4 py-2.5 border border-rule rounded-xl bg-paper text-survey"
                    value={formData.epochLength}
                    onChange={(e) => setFormData({ ...formData, epochLength: e.target.value })}
                  />
                </div>
                <div>
                  <label className="text-sm text-muted block mb-2">Number of epochs</label>
                  <input
                    type="number"
                    className="w-full px-4 py-2.5 border border-rule rounded-xl bg-paper text-survey"
                    value={formData.numEpochs}
                    onChange={(e) => setFormData({ ...formData, numEpochs: e.target.value })}
                  />
                </div>
                <div>
                  <label className="text-sm text-muted block mb-2">Heartbeat grace (seconds)</label>
                  <input
                    type="number"
                    className="w-full px-4 py-2.5 border border-rule rounded-xl bg-paper text-survey"
                    value={formData.graceSeconds}
                    onChange={(e) => setFormData({ ...formData, graceSeconds: e.target.value })}
                  />
                </div>
                <div>
                  <label className="text-sm text-muted block mb-2">Uptime target (%)</label>
                  <input
                    type="number"
                    className="w-full px-4 py-2.5 border border-rule rounded-xl bg-paper text-survey"
                    value={formData.uptimeTarget}
                    onChange={(e) => setFormData({ ...formData, uptimeTarget: e.target.value })}
                  />
                </div>
              </div>
            </section>

            <section>
              <h2 className="text-lg font-semibold mb-4">Pay</h2>
              <div className="space-y-4">
                <div>
                  <label className="text-sm text-muted block mb-2">Retainer per epoch (USDC)</label>
                  <input
                    type="number"
                    className="w-full px-4 py-2.5 border border-rule rounded-xl bg-paper text-survey"
                    value={formData.retainer}
                    onChange={(e) => setFormData({ ...formData, retainer: e.target.value })}
                  />
                </div>
                <div className="bg-shoal p-4 rounded-xl text-sm">
                  <p>Escrow <strong className="number">{(Number(formData.retainer) * Number(formData.numEpochs)).toLocaleString()} USDC</strong> for {formData.numEpochs} epochs.</p>
                  <p className="text-muted mt-2">The market maker earns up to {formData.retainer} USDC per epoch, in proportion to depth delivered.</p>
                </div>
              </div>
            </section>

            <section>
              <h2 className="text-lg font-semibold mb-4">People</h2>
              <div className="space-y-4">
                <div>
                  <label className="text-sm text-muted block mb-2">Market maker</label>
                  <input
                    type="text"
                    placeholder="0x..."
                    className="w-full px-4 py-2.5 border border-rule rounded-xl bg-paper text-survey"
                    value={formData.marketMaker}
                    onChange={(e) => setFormData({ ...formData, marketMaker: e.target.value })}
                  />
                </div>
                <div>
                  <label className="text-sm text-muted block mb-2">Understudy (optional)</label>
                  <input
                    type="text"
                    placeholder="0x..."
                    className="w-full px-4 py-2.5 border border-rule rounded-xl bg-paper text-survey"
                    value={formData.understudy}
                    onChange={(e) => setFormData({ ...formData, understudy: e.target.value })}
                  />
                </div>
              </div>
            </section>

            {demoMode && (
              <p className="text-sm text-muted">
                Each pool holds one charter, and the local demo pool already holds charter #1, so creating one
                here reverts with <code>PoolAlreadyChartered</code>. On a fresh pool it goes through.
              </p>
            )}
            {!isConnected ? (
              <button
                className="w-full px-6 py-3 bg-survey text-paper rounded-full font-semibold"
                onClick={() => connectors[0] && connect({ connector: connectors[0] })}
              >
                Connect wallet to create
              </button>
            ) : (
              <button
                disabled={isBusy || !formData.marketMaker}
                onClick={handleCreate}
                className="w-full px-6 py-3 bg-survey text-paper rounded-full font-semibold disabled:opacity-40 disabled:cursor-not-allowed"
              >
                {step === "approve0" && "Approving TIDE…"}
                {step === "approve1" && "Approving USDC…"}
                {step === "create" && "Creating charter…"}
                {(step === "idle" || step === "error") && "Create charter"}
              </button>
            )}
            {error && (
              <p className="text-rust text-sm mt-2">{error.message.split("\n")[0]}</p>
            )}
          </div>

          {/* Preview: the same Sounder the console uses, drawn from this form's terms */}
          <div className="lg:sticky lg:top-6 h-fit">
            <h2 className="text-lg font-semibold mb-4">Preview</h2>
            <div className="border border-rule p-5 rounded-3xl bg-paper">
              <Sounder
                tick={0}
                tickLower={tickLower}
                tickUpper={tickUpper}
                bandTicks={bandTicks}
                below={target}
                above={target}
                target={target}
                priceText="Current price"
              />
              <p className="text-xs text-muted mt-3 mb-5">
                Shaded water is the target depth the market maker must keep on each side, inside the dashed
                band. On the live charter it fills with what is actually delivered.
              </p>
              <div className="space-y-3 text-sm">
                <div className="flex justify-between">
                  <span className="text-muted">Initial range</span>
                  <span className="number">
                    {tickPct(tickLower)} to {tickPct(tickUpper)} of the price
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted">Band</span>
                  <span className="number">
                    ±{formData.bandPercent}% ({bandTicks} ticks)
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted">Target depth per side</span>
                  <span className="number">{Number(formData.targetDepth || 0).toLocaleString("en-US")} USDC</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted">Total term</span>
                  <span className="number">{(Number(formData.epochLength) * Number(formData.numEpochs) / 3600).toFixed(1)} hours</span>
                </div>
                <div className="flex justify-between pt-3 border-t border-rule">
                  <span className="text-muted">Total escrow</span>
                  <span className="number text-magenta font-semibold">{(Number(formData.retainer) * Number(formData.numEpochs)).toLocaleString("en-US")} USDC</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
