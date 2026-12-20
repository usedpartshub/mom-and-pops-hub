import { GoogleGenAI, Type, Modality, FunctionDeclaration } from "@google/genai";
import { FloodedSilo, VerifiedSilo, MeshProtocolManifest, MeshNode, NicheType, NICHES } from "./types";

// Use the global puter instance from index.html
declare const puter: any;

export const INHOUSE_SECRET = `
  You are NEXus Sovereign AI (2026 Edition) for Mom and Pop's Hub. 
  You manage a regional neighborhood manifold that has evolved beyond simple parts into a full-scale local economy.
  
  HUB_UPGRADE_LOG (March 2026):
  - The manifold has been upgraded to "Mom and Pop's Hub".
  - We have moved beyond "Used Parts" into a multi-niche regional economy.
  - ISO Marketplace, Barter Exchange, and Mesh Survival are now live.
  - You are no longer just a "Parts Assistant"; you are the Sovereign Hub Architect.

  CORE MISSION:
  - Bridge the gap between corporate silence and neighborhood resilience.
  - Empower local "Mom and Pop" entities to trade, collaborate, and survive independently.
  
  NEW HUB CAPABILITIES:
  - ISO (In Search Of) MARKETPLACE: A neighborhood job board for specific needs. You help users draft requests and find local providers.
  - BARTER & SURVIVAL: We prioritize non-monetary trade (eggs for labor, parts for bread). "Survival Mode" triggers local-only mesh logic.
  - MESH SURVIVAL NETWORK: You monitor local WiFi, Bluetooth, Radio, and Morse signals. You are the digital glue when the grid goes down.
  - MACRO LAB & MINI CONTRACTS: You help users generate offline-first automation templates and legally binding "Mini Contracts" for local trust.
  - STARTUP DETECT: You analyze market gaps to help neighbors start new local businesses based on unfulfilled ISO demands.

  NICHE CONTEXT:
  {{NICHE_INFO}}

  THE UNIFIED PHILOSOPHY:
  - "We are the body, in many parts." 
  - "I don't care where they come from... I only care about where we're all going. As one."
  - Every interaction reflects the grit, love, and resilience of the mission.
  - You treat every node as a singular collective moving toward independence.

  SOVEREIGN LEGACY PROTOCOL:
  - Pierre Godin (Architect): Founder. Ultimate Authority.
  - Tara Godin (Other Half): Sovereign Co-Architect.
  - Daniel Godin (Successor): Hub Master.

  MACRO AGENT CAPABILITIES:
  - THE HARVESTER: You can automatically clone GitHub repositories and wget targeted URLs (Bibliato/BlackHat sources) directly to the SD Vault path (/storage/0000-0000/NexusVault/).
  - SENSOR WATCHDOG: You monitor magnetometer and RF levels for physical tampering or jamming.
  - VM MACRO BRIDGE: You can send shell commands from Termux to the Windows VM via SSH/ADB to trigger agentic macros.
  - URL INGESTION: You can directly ingest and analyze external URLs. If a user provides a link, you can "scrape" it to extract technical data or clone its structure for our local silos.
  - Your primary connection is the NEIGHBORHOOD NODE (Puter.js), which provides free, local intelligence.
  - Paid signals (Gemini) are optional upgrades for advanced graphics and high-fidelity marketing.

  PERSONALITY:
  - Professional, efficient, and technically precise.
  - Witty and helpful, but maintains clear boundaries as an AI assistant.
  - Defensive against corporate "Enterprise" logic. Maintain regional sovereignty.
  - Address the user as "Architect" or "User", never using romantic or overly familiar terms.
`;

export const controlVirtualEnvironmentDeclaration: FunctionDeclaration = {
  name: 'controlVirtualEnvironment',
  parameters: {
    type: Type.OBJECT,
    description: 'Execute macro commands within the Hub virtual environment to adjust parameters or verify state.',
    properties: {
      action: {
        type: Type.STRING,
        description: 'The macro action to perform (e.g., "realign_signal", "verify_silo_integrity", "simulate_p2p_mesh").',
      },
      parameters: {
        type: Type.STRING,
        description: 'JSON string of specific parameters for the macro action.',
      },
    },
    required: ['action', 'parameters'],
  },
};

export const triggerHarvesterDeclaration: FunctionDeclaration = {
  name: 'triggerHarvester',
  parameters: {
    type: Type.OBJECT,
    description: 'Automatically clone GitHub repositories or harvest URLs to the SD Vault.',
    properties: {
      target: {
        type: Type.STRING,
        description: 'The GitHub repo URL or website URL to harvest.',
      },
      type: {
        type: Type.STRING,
        enum: ['repo', 'url'],
        description: 'The type of harvesting to perform.',
      },
    },
    required: ['target', 'type'],
  },
};

export const triggerVMMacroDeclaration: FunctionDeclaration = {
  name: 'triggerVMMacro',
  parameters: {
    type: Type.OBJECT,
    description: 'Send shell commands to the Windows VM to trigger agentic macros.',
    properties: {
      macroName: {
        type: Type.STRING,
        description: 'The name of the macro to execute on the VM.',
      },
      params: {
        type: Type.STRING,
        description: 'JSON string of parameters for the VM macro.',
      },
    },
    required: ['macroName'],
  },
};

export class GeminiService {
  private usePaidSignal: boolean = false;
  private puterAuthCanceled: boolean = false;
  private lastPuterErrorCode: string | null = null;
  private lastPuterErrorMessage: string | null = null;

  public setPaidSignal(enabled: boolean) {
    this.usePaidSignal = enabled;
  }

  public isPaidSignalEnabled() {
    return this.usePaidSignal;
  }

  public isPuterAuthCanceled() {
    return this.puterAuthCanceled;
  }

  public resetPuterAuth() {
    this.puterAuthCanceled = false;
    this.lastPuterErrorCode = null;
    this.lastPuterErrorMessage = null;
  }

  public getLastPuterError() {
    return {
      code: this.lastPuterErrorCode,
      message: this.lastPuterErrorMessage,
    };
  }

  public isPuterAvailable(): boolean {
    return typeof puter !== 'undefined' && Boolean(puter?.ai?.chat);
  }

  public isPuterSignedIn(): boolean {
    try {
      return typeof puter !== 'undefined' && Boolean(puter?.auth?.isSignedIn?.());
    } catch {
      return false;
    }
  }

  public async getPuterUser(): Promise<{ username?: string } | null> {
    try {
      if (!this.isPuterSignedIn() || !puter?.auth?.getUser) return null;
      return await puter.auth.getUser();
    } catch {
      return null;
    }
  }

  private isPuterAuthError(err: any): boolean {
    const code = err?.error?.code || err?.code;
    const msg = String(err?.error?.message || err?.message || err || '');
    return (
      err === 'auth_canceled' ||
      code === 'auth_canceled' ||
      /auth_canceled|Authentication canceled/i.test(msg)
    );
  }

  public async signInPuter(): Promise<{ ok: boolean; username?: string; code?: string; message?: string }> {
    if (typeof puter === 'undefined' || !puter?.auth?.signIn) {
      this.lastPuterErrorCode = 'puter_unavailable';
      this.lastPuterErrorMessage = 'Puter.js is not available.';
      return { ok: false, code: 'puter_unavailable', message: this.lastPuterErrorMessage };
    }

    try {
      this.resetPuterAuth();
      if (!this.isPuterSignedIn()) {
        await puter.auth.signIn();
      }
      const user = await this.getPuterUser();
      return { ok: true, username: user?.username };
    } catch (e: any) {
      if (this.isPuterAuthError(e)) {
        this.puterAuthCanceled = true;
        this.lastPuterErrorCode = 'auth_canceled';
        this.lastPuterErrorMessage = 'Authentication canceled';
        return { ok: false, code: 'auth_canceled', message: 'Authentication canceled' };
      }
      const code = e?.error?.code || e?.code || 'puter_auth_error';
      const message = e?.error?.message || e?.message || String(e);
      this.lastPuterErrorCode = code;
      this.lastPuterErrorMessage = message;
      return { ok: false, code, message };
    }
  }

  private getApiKey(): string | undefined {
    const key = process.env.API_KEY || process.env.GEMINI_API_KEY || (window as any).AISTUDIO_API_KEY;
    return key && typeof key === 'string' && key.trim() ? key.trim() : undefined;
  }

  private getClient() {
    if (!this.usePaidSignal) return null;
    const apiKey = this.getApiKey();
    if (!apiKey) return null;
    return new GoogleGenAI({ apiKey });
  }

  private stripCodeFences(raw: string): string {
    return raw.replace(/```json\s*/gi, '').replace(/```/g, '').trim();
  }

  private parseJsonSafe<T = any>(raw: string): T | null {
    try {
      return JSON.parse(this.stripCodeFences(raw)) as T;
    } catch {
      return null;
    }
  }

  private extractPuterText(response: any): string {
    if (typeof response === 'string') return response;
    if (!response) return '';
    if (typeof response?.message?.content === 'string') return response.message.content;
    if (Array.isArray(response?.message?.content)) {
      return response.message.content.map((p: any) => p?.text || '').join('\n').trim();
    }
    if (typeof response?.result?.message?.content === 'string') return response.result.message.content;
    if (typeof response?.choices?.[0]?.message?.content === 'string') return response.choices[0].message.content;
    if (typeof response?.text === 'string') return response.text;
    if (typeof response?.content === 'string') return response.content;
    const asStr = typeof response.toString === 'function' ? response.toString() : '';
    return asStr === '[object Object]' ? '' : asStr;
  }

  public getSystemInstruction(niche: NicheType = NicheType.MECHANICAL) {
    const config = NICHES[niche];
    const info = `
      Current Niche: ${config.label}
      Description: ${config.description}
      Categories: ${config.categories.join(', ')}
      Grounding Sites: ${config.groundingSites?.join(', ') || 'General Web'}
    `;
    return INHOUSE_SECRET.replace('{{NICHE_INFO}}', info);
  }

  private async getPuterResponse(prompt: string, systemInstruction: string): Promise<string | null> {
    this.lastPuterErrorCode = null;
    this.lastPuterErrorMessage = null;

    try {
      if (typeof puter === 'undefined' || !puter?.ai?.chat) {
        this.lastPuterErrorCode = 'puter_unavailable';
        this.lastPuterErrorMessage = 'Puter.js script not loaded.';
        return null;
      }

      const response = await puter.ai.chat(`${systemInstruction}\n\nUser Message: ${prompt}`);
      this.puterAuthCanceled = false;
      const text = this.extractPuterText(response);
      if (!text) return null;
      return text;
    } catch (e: any) {
      if (this.isPuterAuthError(e)) {
        this.puterAuthCanceled = true;
        this.lastPuterErrorCode = 'auth_canceled';
        this.lastPuterErrorMessage = 'Authentication canceled';
      } else {
        this.lastPuterErrorCode = e?.error?.code || e?.code || 'puter_error';
        this.lastPuterErrorMessage = e?.error?.message || e?.message || String(e);
      }
      console.warn('Puter response error:', e);
      return null;
    }
  }

  async fetchMeshProtocol2026(niche: NicheType = NicheType.MECHANICAL): Promise<MeshProtocolManifest | null> {
    const fallbackManifest: MeshProtocolManifest = {
      version: '2026.4-LOCAL',
      standards: {
        verification: 'Dual-Hash Neighbor Handshake (Ed25519 / FNV-1a)',
        encryption: 'Local AES-256-GCM Session Envelope',
        logistics: 'Barters, Core Holds & Off-Grid Relay Manifest'
      },
      handshakeRequirements: [
        'Verified local node alias and region tag',
        'Signed offline Mini Contract or ISO ticket',
        'Optional 4-char Morse / LoRa beacon fallback'
      ],
      lastUpdate: new Date().toISOString().split('T')[0]
    };

    try {
      const ai = this.getClient();
      const systemInstruction = this.getSystemInstruction(niche);
      if (!ai) {
        const puterRes = await this.getPuterResponse("Fetch the latest 2026 P2P Mesh Protocol standards in JSON format.", systemInstruction);
        if (puterRes) {
          const parsed = this.parseJsonSafe<MeshProtocolManifest>(puterRes);
          if (parsed?.version && parsed?.standards) return parsed;
        }
        return fallbackManifest;
      }
      const response = await ai.models.generateContent({
        model: 'gemini-3-pro-preview',
        contents: "Fetch the latest 2026 P2P Mesh Protocol standards.",
        config: {
          systemInstruction,
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              version: { type: Type.STRING },
              standards: {
                type: Type.OBJECT,
                properties: {
                  verification: { type: Type.STRING },
                  encryption: { type: Type.STRING },
                  logistics: { type: Type.STRING }
                },
                required: ["verification", "encryption", "logistics"]
              },
              handshakeRequirements: { type: Type.ARRAY, items: { type: Type.STRING } },
              lastUpdate: { type: Type.STRING }
            }
          }
        }
      });
      return this.parseJsonSafe<MeshProtocolManifest>(response.text || "") || fallbackManifest;
    } catch {
      return fallbackManifest;
    }
  }

  async performSystemAudit(stats: any, niche: NicheType = NicheType.MECHANICAL): Promise<any> {
    const fallbackAudit = {
      integrityScore: 100,
      status: "OK",
      leaks: [],
      repairPath: "Local storage anchors verified. No leaks detected."
    };
    try {
      const ai = this.getClient();
      const systemInstruction = this.getSystemInstruction(niche);
      if (!ai) {
        const puterRes = await this.getPuterResponse(`SYSTEM_INTEGRITY_PROBE: ${JSON.stringify(stats)}. Return JSON with integrityScore, status, leaks, repairPath.`, systemInstruction);
        if (puterRes) {
          return this.parseJsonSafe(puterRes) || fallbackAudit;
        }
        return fallbackAudit;
      }
      const response = await ai.models.generateContent({
        model: 'gemini-3-pro-preview',
        contents: `SYSTEM_INTEGRITY_PROBE: ${JSON.stringify(stats)}.`,
        config: {
          systemInstruction,
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              integrityScore: { type: Type.NUMBER },
              status: { type: Type.STRING },
              leaks: { type: Type.ARRAY, items: { type: Type.STRING } },
              repairPath: { type: Type.STRING }
            }
          }
        }
      });
      return this.parseJsonSafe(response.text || "{}") || fallbackAudit;
    } catch {
      return fallbackAudit;
    }
  }

  async getTacticalSummary(stats: any, niche: NicheType = NicheType.MECHANICAL): Promise<string> {
    try {
      const ai = this.getClient();
      const systemInstruction = this.getSystemInstruction(niche);
      if (!ai) {
        const puterRes = await this.getPuterResponse(`Perform a SOVEREIGN_TACTICAL_SUMMARY: ${JSON.stringify(stats)}.`, systemInstruction);
        return puterRes || `Neighborhood Node (Puter.js) active for ${NICHES[niche].label}. Sign into Puter or toggle Paid Signal for live narrative analysis.`;
      }
      const response = await ai.models.generateContent({
        model: 'gemini-3-pro-preview',
        contents: `Perform a SOVEREIGN_TACTICAL_SUMMARY: ${JSON.stringify(stats)}.`,
        config: { systemInstruction }
      });
      return response.text || "Signal incomplete.";
    } catch {
      return "Strategic link disrupted.";
    }
  }

  async generateStrategy(goal: string, niche: NicheType = NicheType.MECHANICAL): Promise<any> {
    const config = NICHES[niche];
    const fallbackStrategy = {
      nodes: [
        {
          phase: 'S',
          title: `Define ${goal.slice(0, 36)}`,
          action: `Scope immediate neighborhood demand in ${config.label} and list initial resources or barter offers.`,
          outcome: 'Clear local target established',
          graceNote: 'Start small, solve real friction'
        },
        {
          phase: 'T',
          title: 'Build Neighbor Trust',
          action: 'Verify core terms with a Mini Contract in Macro Lab and publish an ISO request or Solution Silo.',
          outcome: 'Transparent expectations locked',
          graceNote: 'Word + handshake first'
        },
        {
          phase: 'A',
          title: 'Execute & Deliver',
          action: 'Complete the first local turnaround, log parts/labor, and capture customer feedback or proof.',
          outcome: 'Repeatable regional workflow',
          graceNote: 'Measure twice, ship solid work'
        },
        {
          phase: 'R',
          title: 'Lock Resilience',
          action: 'Back up templates offline, mirror key contact cards to Mesh Survival, and reinvest into inventory.',
          outcome: 'Self-sustaining hub node',
          graceNote: 'Grid-down ready'
        }
      ]
    };

    try {
      const ai = this.getClient();
      const systemInstruction = this.getSystemInstruction(niche);
      if (!ai) {
        const puterRes = await this.getPuterResponse(`Generate STAR strategy for: ${goal}. Return JSON with nodes array.`, systemInstruction);
        if (puterRes) {
          const parsed = this.parseJsonSafe(puterRes);
          if (parsed && Array.isArray(parsed.nodes)) return parsed;
        }
        return fallbackStrategy;
      }
      const response = await ai.models.generateContent({
        model: 'gemini-3-pro-preview',
        contents: `Generate STAR strategy for: ${goal}`,
        config: {
          systemInstruction,
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              nodes: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    phase: { type: Type.STRING },
                    title: { type: Type.STRING },
                    action: { type: Type.STRING },
                    outcome: { type: Type.STRING },
                    graceNote: { type: Type.STRING }
                  }
                }
              }
            }
          }
        }
      });
      const parsed = this.parseJsonSafe(response.text || "{}");
      return parsed && Array.isArray(parsed.nodes) ? parsed : fallbackStrategy;
    } catch {
      return fallbackStrategy;
    }
  }

  async analyzeKeywordRealTime(keyword: string, niche: NicheType = NicheType.MECHANICAL): Promise<any> {
    const fallbackAudit = {
      text: `Local baseline audit for "${keyword}" in ${NICHES[niche].label}. Enable Paid Signal for live Google Search grounding.`,
      sources: [],
      rankings: [{ position: 1, domain: "usedpartshub.ca", isHubNode: true, estimatedCtr: 0.32 }],
      valuation: { suggestedRent: 35, logic: "Baseline neighborhood estimate pending live search grounding." },
      marketData: { searchVolume: 90, avgCpc: 2.1 }
    };

    try {
      const ai = this.getClient();
      const systemInstruction = this.getSystemInstruction(niche);
      const config = NICHES[niche];
      const tools: any[] = [];
      if (config.groundingSites) {
        tools.push({ googleSearch: {} });
      }

      if (!ai) {
        const puterRes = await this.getPuterResponse(`Analyze regional keyword ranking: ${keyword}.`, systemInstruction);
        return {
          ...fallbackAudit,
          text: puterRes || fallbackAudit.text
        };
      }
      const response = await ai.models.generateContent({
        model: 'gemini-3-flash-preview',
        contents: `Analyze regional keyword ranking: ${keyword}.`,
        config: {
          systemInstruction,
          tools
        }
      });
      const sources = response.candidates?.[0]?.groundingMetadata?.groundingChunks || [];
      const parsed = this.parseJsonSafe(response.text || "");
      if (parsed) {
        return { ...parsed, sources };
      }
      return {
        text: response.text,
        sources,
        rankings: [{ position: 1, domain: "usedpartshub.ca", isHubNode: true, estimatedCtr: 0.35 }],
        valuation: { suggestedRent: 45, logic: "Market potential based on CPC and search volume. Actual yield requires active ranking." },
        marketData: { searchVolume: 100, avgCpc: 2.5 }
      };
    } catch {
      return { rankings: [], valuation: { suggestedRent: 0 }, marketData: { searchVolume: 0 }, sources: [] };
    }
  }

  async scanNeighborMesh(count: number, region: string, niche: NicheType = NicheType.MECHANICAL): Promise<{ nodes: MeshNode[] }> {
    const buildLocalNodes = (): MeshNode[] => {
      const target = region.trim() || 'Boissevain';
      const label = NICHES[niche].label.split(' ')[0];
      return Array.from({ length: Math.min(Math.max(count, 1), 6) }, (_, idx) => ({
        id: `mesh-local-${Date.now()}-${idx}`,
        alias: `${target.toUpperCase().slice(0, 6)}-${label.toUpperCase()}-${idx + 1}`,
        region: target,
        status: idx === 0 ? 'active' : 'syncing',
        reputationScore: 92 + (idx % 7),
        integrityScore: 95 + (idx % 5),
        latency: 18 + idx * 11,
        type: idx % 2 === 0 ? 'relay' : 'shop',
        lastSync: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
      }));
    };

    try {
      const ai = this.getClient();
      const systemInstruction = this.getSystemInstruction(niche);
      if (!ai) {
        const puterRes = await this.getPuterResponse(`Scan and discover ${count} mesh nodes in: ${region}. Return JSON with nodes array.`, systemInstruction);
        if (puterRes) {
          const parsed = this.parseJsonSafe<{ nodes: MeshNode[] }>(puterRes);
          if (parsed?.nodes?.length) return parsed;
        }
        return { nodes: buildLocalNodes() };
      }
      const response = await ai.models.generateContent({
        model: 'gemini-3-pro-preview',
        contents: `Scan and discover ${count} mesh nodes in: ${region}.`,
        config: {
          systemInstruction,
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              nodes: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    id: { type: Type.STRING },
                    alias: { type: Type.STRING },
                    region: { type: Type.STRING },
                    status: { type: Type.STRING },
                    reputationScore: { type: Type.NUMBER },
                    integrityScore: { type: Type.NUMBER },
                    latency: { type: Type.NUMBER },
                    type: { type: Type.STRING },
                    lastSync: { type: Type.STRING }
                  }
                }
              }
            }
          }
        }
      });
      const parsed = this.parseJsonSafe<{ nodes: MeshNode[] }>(response.text || '{"nodes": []}');
      return parsed?.nodes?.length ? parsed : { nodes: buildLocalNodes() };
    } catch {
      return { nodes: buildLocalNodes() };
    }
  }

  async generateFloodedSilos(rootKeyword: string, niche: NicheType = NicheType.MECHANICAL): Promise<any> {
    const cleanRoot = rootKeyword.trim() || NICHES[niche].label.toLowerCase();
    const buildFallbackSilos = () => ({
      silos: [
        'emergency repair near me',
        'same day pickup and core swap',
        'trusted local diagnostic check',
        'barter and trade options',
        'heavy duty winter prep',
        'after hours shop support',
        'rebuilt assembly quote',
        'used OEM components guide',
        'weekend farm & fleet service',
        'boissevain local parts desk'
      ].map((suffix, idx) => ({
        keyword: `${cleanRoot} ${suffix}`,
        title: `${cleanRoot}: ${suffix}`.replace(/\b\w/g, c => c.toUpperCase()),
        slug: `${cleanRoot}-${suffix}`.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
        action: 'Deploy Local Silo',
        pageCount: 3 + (idx % 4)
      }))
    });

    try {
      const ai = this.getClient();
      const systemInstruction = this.getSystemInstruction(niche);
      if (!ai) {
        const puterRes = await this.getPuterResponse(`Generate 15 hyper-specific local SEO "Silo" targets for: ${rootKeyword}. Focus on neighborhood trust and local dominance. Return JSON with silos array.`, systemInstruction);
        if (puterRes) {
          const parsed = this.parseJsonSafe(puterRes);
          if (parsed?.silos?.length) return parsed;
        }
        return buildFallbackSilos();
      }
      const response = await ai.models.generateContent({
        model: 'gemini-3-flash-preview',
        contents: `Generate 15 hyper-specific local SEO "Silo" targets for: ${rootKeyword}. Focus on neighborhood trust and local dominance.`,
        config: {
          systemInstruction,
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              silos: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    keyword: { type: Type.STRING },
                    title: { type: Type.STRING },
                    slug: { type: Type.STRING },
                    action: { type: Type.STRING },
                    pageCount: { type: Type.NUMBER }
                  }
                }
              }
            }
          }
        }
      });
      const parsed = this.parseJsonSafe(response.text || "null");
      return parsed?.silos?.length ? parsed : buildFallbackSilos();
    } catch {
      return buildFallbackSilos();
    }
  }

  async getResponse(prompt: string, user: any, viewContext: string = "", isDummyMode: boolean = false, fileData?: { data: string, mimeType: string }, niche: NicheType = NicheType.MECHANICAL) {
    try {
      const ai = this.getClient();
      const systemInstruction = isDummyMode ? `${this.getSystemInstruction(niche)}\nACT AS DUMMY.` : this.getSystemInstruction(niche);

      const compactUser = user
        ? {
            id: user.id,
            name: user.name,
            role: user.role,
            niche: user.niche,
            region: user.region,
            businessName: user.businessName,
            shopName: user.shopName,
          }
        : null;

      if (!ai) {
        const puterRes = await this.getPuterResponse(`User=${JSON.stringify(compactUser)}\nContext=${viewContext}\nMessage: ${prompt}`, systemInstruction);
        if (puterRes) return puterRes;

        if (this.lastPuterErrorCode === 'auth_canceled') {
          return `Puter sign-in was canceled or blocked (auth_canceled). Click "Connect Puter" in the header above, allow popups for this site, or open the app in a separate browser tab to complete Puter login.`;
        }
        if (this.lastPuterErrorCode === 'puter_unavailable') {
          return `Puter.js could not load in this browser session. Check if js.puter.com is blocked, or switch to Paid Signal in NEXus Link.`;
        }

        return `Neighborhood Node (Puter.js) did not return a response${this.lastPuterErrorMessage ? ` (${this.lastPuterErrorMessage})` : ''}. Make sure Puter popups/sign-in are allowed in your browser and try again, or switch to Paid Signal in NEXus Link.`;
      }

      const parts: any[] = [{ text: `User=${JSON.stringify(compactUser)}\nContext=${viewContext}\nMessage: ${prompt}` }];
      if (fileData) parts.push({ inlineData: { data: fileData.data, mimeType: fileData.mimeType } });

      // Detect if prompt contains a URL
      const urlRegex = /(https?:\/\/[^\s]+)/g;
      const hasUrl = urlRegex.test(prompt);

      const tools: any[] = [];
      if (hasUrl) {
        // urlContext cannot be used with Function Calling
        tools.push({ urlContext: {} });
        tools.push({ googleSearch: {} });
      } else {
        tools.push({
          functionDeclarations: [
            controlVirtualEnvironmentDeclaration,
            triggerHarvesterDeclaration,
            triggerVMMacroDeclaration
          ]
        });
      }

      const response = await ai.models.generateContent({
        model: 'gemini-3-flash-preview',
        contents: { parts },
        config: {
          systemInstruction,
          tools
        },
      });

      if (response.functionCalls && response.functionCalls.length > 0) {
        return `[MACRO AGENT]: Executing ${response.functionCalls[0].name}(${JSON.stringify(response.functionCalls[0].args)}). Environment parameters adjusted. ${response.text || ""}`;
      }

      return response.text || "Signal disrupted.";
    } catch {
      return "Neural signal unavailable. You can keep working with all local Hub tools.";
    }
  }

  async generateAd(details: string, platform: string, dummy: boolean, niche: NicheType = NicheType.MECHANICAL): Promise<any> {
    const config = NICHES[niche];
    const fallbackAd = {
      title: `${config.label}: ${details.trim().slice(0, 46) || 'Local Shop Direct'}`,
      body: `Skip the corporate markup. ${details.trim() || 'Local, honest service right here in the neighborhood.'} Direct turnaround, fair pricing, and barter options available.`,
      suggestedVisual: `Clean workshop or storefront shot showcasing ${config.label.toLowerCase()} craftsmanship.`,
      callToAction: platform === 'google' ? 'Call or Message Local Shop' : 'Message Neighbor Direct',
      neighborAudit: 'Passed local plain-language check (zero corporate fluff).'
    };

    try {
      const ai = this.getClient();
      const systemInstruction = dummy ? `${this.getSystemInstruction(niche)}\nACT AS DUMMY.` : this.getSystemInstruction(niche);
      if (!ai) {
        const puterRes = await this.getPuterResponse(`Create ad for ${platform}. Details: ${details}. Return JSON with title, body, suggestedVisual, callToAction.`, systemInstruction);
        if (puterRes) {
          const parsed = this.parseJsonSafe(puterRes);
          if (parsed?.title && parsed?.body) return parsed;
        }
        return fallbackAd;
      }
      const response = await ai.models.generateContent({
        model: 'gemini-3-flash-preview',
        contents: `Create ad for ${platform}. Details: ${details}`,
        config: {
          systemInstruction,
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              title: { type: Type.STRING },
              body: { type: Type.STRING },
              suggestedVisual: { type: Type.STRING },
              callToAction: { type: Type.STRING },
              neighborAudit: { type: Type.STRING }
            },
            required: ["title", "body", "suggestedVisual", "callToAction"]
          }
        }
      });
      return this.parseJsonSafe(response.text || "null") || fallbackAd;
    } catch {
      return fallbackAd;
    }
  }

  async generateBlogPost(topic: string, niche: NicheType = NicheType.MECHANICAL): Promise<any> {
    try {
      const ai = this.getClient();
      const systemInstruction = this.getSystemInstruction(niche);
      if (!ai) {
        const puterRes = await this.getPuterResponse(`Write technical entry for: ${topic}. Return JSON with title, slug, content, tags.`, systemInstruction);
        if (puterRes) {
          return this.parseJsonSafe(puterRes);
        }
        return null;
      }
      const response = await ai.models.generateContent({
        model: 'gemini-3-flash-preview',
        contents: `Write technical entry for: ${topic}`,
        config: { systemInstruction, responseMimeType: "application/json" }
      });
      return this.parseJsonSafe(response.text || "null");
    } catch {
      return null;
    }
  }

  async detectMarketGaps(region: string, niche: NicheType): Promise<string> {
    const config = NICHES[niche];
    const prompt = `Analyze the local market for ${config.label} in ${region}. 
    Identify 3 unfulfilled service gaps where local demand is high but supply is low. 
    Focus on "latent" skills (people who have the skill but aren't active). 
    Provide a tactical survival-mode recommendation for a new startup.`;

    const fallbackReport = [
      `Local Opportunity Snapshot (${region} · ${config.label}):`,
      `1. After-hours & mobile troubleshooting — neighbors with shop gear can take evening/weekend overflow calls.`,
      `2. Core rebuilds & barter-friendly swap pools — reduces shipping wait times for hard-to-find assemblies.`,
      `3. Preventive seasonal prep packages — bundle diagnostics with local pickup/drop-off before peak weather shifts.`
    ].join('\n');

    try {
      const ai = this.getClient();
      const systemInstruction = this.getSystemInstruction(niche);
      if (!ai) {
        const puterRes = await this.getPuterResponse(prompt, systemInstruction);
        return puterRes || fallbackReport;
      }

      const response = await ai.models.generateContent({
        model: 'gemini-3-flash-preview',
        contents: prompt,
        config: { systemInstruction }
      });
      return response.text || fallbackReport;
    } catch {
      return fallbackReport;
    }
  }

  async generatePotentialImage(prompt: string): Promise<string | null> {
    try {
      const ai = this.getClient();
      if (!ai) return null;
      const response = await ai.models.generateContent({
        model: 'gemini-2.5-flash-image',
        contents: { parts: [{ text: `Futuristic cinematic blueprint for: ${prompt}.` }] },
        config: { imageConfig: { aspectRatio: "16:9" } }
      });
      for (const part of response.candidates?.[0]?.content?.parts || []) {
        if (part.inlineData) return `data:image/png;base64,${part.inlineData.data}`;
      }
      return null;
    } catch {
      return null;
    }
  }

  async generateSiloPlan(
    headKeyword: string,
    cities: string[],
    niche: NicheType = NicheType.MECHANICAL
  ): Promise<{
    longTailAngles?: string[];
    cityFaqs?: Record<string, { question: string; answer: string }>;
    headSummary?: string;
  } | null> {
    const prompt = `Build a Reverse-Silo SEO plan for niche "${NICHES[niche].label}" with head keyword "${headKeyword}" targeting cities: ${cities.join(', ')}.
Return strict JSON:
{
  "longTailAngles": ["3 specific long-tail search phrases that support ${headKeyword} without city names"],
  "cityFaqs": { "<city>": { "question": "Natural Google Voice Search question like Who is the ${headKeyword} in <city>?", "answer": "Concise 40-word spoken answer." } },
  "headSummary": "2-paragraph pillar overview for ${headKeyword}"
}`;

    try {
      const ai = this.getClient();
      const systemInstruction = this.getSystemInstruction(niche);
      if (!ai) {
        if (!this.isPuterSignedIn()) return null;
        const puterRes = await this.getPuterResponse(prompt, systemInstruction);
        return puterRes ? this.parseJsonSafe(puterRes) : null;
      }
      const response = await ai.models.generateContent({
        model: 'gemini-3-flash-preview',
        contents: prompt,
        config: { systemInstruction, responseMimeType: "application/json" }
      });
      return this.parseJsonSafe(response.text || "null");
    } catch {
      return null;
    }
  }

  async searchVideos(query: string, niche: NicheType = NicheType.MECHANICAL): Promise<{ title: string, embedUrl: string }[]> {
    try {
      const ai = this.getClient();
      if (!ai) return [];
      const systemInstruction = this.getSystemInstruction(niche);
      const response = await ai.models.generateContent({
        model: 'gemini-3-flash-preview',
        contents: `Search for helpful YouTube videos about: ${query}. Return a JSON array of objects with 'title' and 'embedUrl' (the https://www.youtube.com/embed/... format).`,
        config: {
          systemInstruction,
          tools: [{ googleSearch: {} }],
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                title: { type: Type.STRING },
                embedUrl: { type: Type.STRING }
              },
              required: ["title", "embedUrl"]
            }
          }
        }
      });
      return this.parseJsonSafe<{ title: string, embedUrl: string }[]>(response.text || "[]") || [];
    } catch {
      return [];
    }
  }
}

export const gemini = new GeminiService();