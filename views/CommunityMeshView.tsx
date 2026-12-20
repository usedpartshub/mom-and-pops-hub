
import React, { useState, useTransition } from 'react';
import { MeshNode, NicheType, NICHES } from '../types';

interface CommunityMeshViewProps {
  initialNodes: MeshNode[];
  onNodesUpdated: (nodes: MeshNode[]) => void;
  onDiscover: (region: string) => Promise<void>;
  niche?: NicheType;
}

const CommunityMeshView: React.FC<CommunityMeshViewProps> = ({ initialNodes, onNodesUpdated, onDiscover, niche = NicheType.MECHANICAL }) => {
  const config = NICHES[niche];
  const [region, setRegion] = useState("Sector-7/North-East");
  const [isPending, startTransition] = useTransition();
  const [isScanning, setIsScanning] = useState(false);

  const handleScan = async () => {
    setIsScanning(true);
    await onDiscover(region);
    setIsScanning(false);
  };

  const handleSyncNode = (nodeId: string) => {
    startTransition(() => {
      const updatedNodes = initialNodes.map(node => 
        node.id === nodeId ? { ...node, status: 'syncing' as const } : node
      );
      onNodesUpdated(updatedNodes);

      // Simulate handshake completion
      setTimeout(() => {
        const finalNodes = updatedNodes.map(node => 
          node.id === nodeId ? { ...node, status: 'active' as const, lastSync: 'JUST_NOW', latency: 8 } : node
        );
        onNodesUpdated(finalNodes);
      }, 1500);
    });
  };

  return (
    <div className="animate-in fade-in slide-in-from-bottom-4 duration-700 space-y-12 pb-24 text-left">
      <div className="flex flex-col md:flex-row justify-between items-end gap-6 mb-8">
        <div className="space-y-2">
          <h2 className="text-4xl md:text-6xl font-orbitron font-black text-white uppercase tracking-tighter leading-none">P2P <span className="text-blue-500">Discovery</span></h2>
          <p className="text-slate-500 text-sm italic">"Neighbor discovery protocol for decentralized shop sovereignty."</p>
        </div>
        
        <div className="flex bg-slate-900/40 backdrop-blur-md border border-white/10 p-2 rounded-3xl w-full md:w-auto shadow-2xl">
          <input 
            type="text" 
            value={region}
            onChange={(e) => setRegion(e.target.value)}
            placeholder="Target Regional Sector..."
            className="bg-transparent px-6 py-4 text-white text-sm outline-none w-full md:w-64 placeholder:text-slate-700 italic font-orbitron"
          />
          <button 
            onClick={handleScan}
            disabled={isScanning}
            className="bg-blue-600 hover:bg-blue-500 text-white px-10 rounded-2xl font-orbitron font-black text-[11px] uppercase tracking-widest transition-all shadow-xl shadow-blue-600/20 active:scale-95 whitespace-nowrap flex items-center gap-3"
          >
            {isScanning ? <i className="fas fa-sync fa-spin"></i> : <i className="fas fa-tower-broadcast"></i>}
            {isScanning ? "PROBING..." : "SCAN REGION"}
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-8">
        {initialNodes.length === 0 && !isScanning && (
          <div className="col-span-full py-32 flex flex-col items-center justify-center text-center space-y-6 opacity-30 border-2 border-dashed border-white/5 rounded-[50px]">
            <i className="fas fa-satellite-dish text-7xl text-slate-800"></i>
            <p className="text-[10px] font-orbitron uppercase tracking-[0.5em] max-w-xs leading-relaxed">Awaiting Initial Discovery Signal from Regional Neighbors</p>
          </div>
        )}

        {initialNodes.map((node) => (
          <div 
            key={node.id} 
            className={`bg-white/10 backdrop-blur-md border rounded-[45px] p-8 shadow-2xl transition-all duration-500 group relative overflow-hidden flex flex-col justify-between h-80 ${
              node.status === 'alert' ? 'border-red-500/30' : node.status === 'syncing' ? 'border-blue-500/50' : 'border-white/5 hover:border-blue-500/30'
            }`}
          >
            <div className="absolute top-0 right-0 p-8 opacity-5 group-hover:scale-125 transition-transform">
               <i className={`fas ${node.type === 'shop' ? 'fa-wrench' : node.type === 'relay' ? 'fa-tower-broadcast' : 'fa-skull-crossbones'} text-7xl text-blue-500`}></i>
            </div>

            <div className="relative z-10">
              <div className="flex justify-between items-start mb-6">
                <div className={`w-14 h-14 rounded-2xl flex items-center justify-center border-2 transition-all ${
                  node.status === 'alert' ? 'bg-red-600 border-red-400 text-white shadow-[0_0_20px_#ef4444]' : 'bg-slate-900 border-white/10 text-blue-400'
                }`}>
                  <i className={`fas ${node.type === 'shop' ? 'fa-shop' : node.type === 'relay' ? 'fa-tower-broadcast' : 'fa-skull'} text-xl`}></i>
                </div>
                <div className="text-right">
                  <div className={`text-[8px] font-orbitron uppercase tracking-widest font-black ${
                    node.status === 'active' ? 'text-emerald-500' : node.status === 'alert' ? 'text-red-500 animate-pulse' : 'text-slate-600'
                  }`}>
                    {node.status.toUpperCase()}
                  </div>
                  <div className="text-[10px] text-white font-black font-orbitron tracking-tight mt-1">{node.latency}MS <span className="text-[7px] text-slate-500">LAG</span></div>
                </div>
              </div>

              <h4 className="text-xl font-orbitron font-black text-white uppercase tracking-tighter mb-1 truncate">{node.alias}</h4>
              <p className="text-[9px] font-orbitron text-slate-500 uppercase tracking-widest font-black truncate">{node.region}</p>
            </div>

            <div className="relative z-10 pt-6 border-t border-white/5 mt-6 flex items-end justify-between">
              <div className="space-y-1">
                <div className="text-[8px] font-orbitron text-slate-600 uppercase tracking-widest font-black">Integrity</div>
                <div className="flex items-center gap-2">
                  <div className="h-1.5 w-24 bg-slate-900 rounded-full overflow-hidden border border-white/5">
                    <div 
                      className={`h-full transition-all duration-1000 ${node.integrityScore > 0.8 ? 'bg-emerald-500 shadow-[0_0_10px_#10b981]' : node.integrityScore > 0.4 ? 'bg-blue-500' : 'bg-red-600'}`} 
                      style={{ width: `${node.integrityScore * 100}%` }}
                    ></div>
                  </div>
                  <span className="text-[9px] font-mono text-white/50">{Math.round(node.integrityScore * 100)}%</span>
                </div>
              </div>

              <button 
                onClick={() => handleSyncNode(node.id)}
                disabled={node.status === 'syncing' || isPending}
                className={`px-6 py-2.5 rounded-xl text-[9px] font-orbitron font-black uppercase tracking-widest transition-all ${
                  node.status === 'syncing' ? 'bg-blue-600 text-white animate-pulse' : 'bg-white/5 border border-white/10 text-slate-400 hover:text-white hover:border-blue-500'
                }`}
              >
                {node.status === 'syncing' ? 'SYNCING...' : 'SYNC_NODE'}
              </button>
            </div>

            <div className="absolute bottom-2 right-8 text-[7px] font-mono text-slate-800 uppercase tracking-tighter font-black group-hover:text-blue-500/30 transition-colors">
              LAST_SYNC: {node.lastSync}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

export default CommunityMeshView;
