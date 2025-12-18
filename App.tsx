
import React, { useState, useRef, useEffect } from 'react';
import { Box, AppStatus, ImageItem, ProcessingConfig } from './types';
import { removeWatermarks } from './services/geminiService';
import BoxLayer from './components/BoxLayer';
import ComparisonView from './components/ComparisonView';

const App: React.FC = () => {
  const [status, setStatus] = useState<AppStatus>('IDLE');
  const [imageList, setImageList] = useState<ImageItem[]>([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [showComparison, setShowComparison] = useState(false);
  const [isManualSelecting, setIsManualSelecting] = useState(true);
  const [imageSize, setImageSize] = useState({ width: 0, height: 0 });
  
  // 右键菜单状态
  const [contextMenu, setContextMenu] = useState<{ x: number, y: number, show: boolean, targetIdx: number } | null>(null);

  const [config, setConfig] = useState<ProcessingConfig>({
    intensity: 85,
    smoothness: 60,
    smartMode: true
  });
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const imgRef = useRef<HTMLImageElement>(null);

  const activeImage = imageList[currentIndex] || null;

  // 强制重新计算图片显示尺寸
  const handleImageLoad = () => {
    if (imgRef.current) {
      const { clientWidth, clientHeight } = imgRef.current;
      setImageSize({ width: clientWidth, height: clientHeight });
    }
  };

  // 响应式尺寸同步
  useEffect(() => {
    const observer = new ResizeObserver(() => {
      handleImageLoad();
    });
    if (imgRef.current) observer.observe(imgRef.current);
    return () => observer.disconnect();
  }, [currentIndex, imageList.length, showComparison]);

  // 点击外部关闭右键菜单
  useEffect(() => {
    const handleClick = () => setContextMenu(null);
    window.addEventListener('click', handleClick);
    return () => window.removeEventListener('click', handleClick);
  }, []);

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []) as File[];
    if (files.length > 0) {
      const readers = files.map(file => {
        return new Promise<ImageItem>((resolve) => {
          const reader = new FileReader();
          reader.onload = (event) => {
            const base64 = event.target?.result as string;
            const img = new Image();
            img.onload = () => {
              resolve({
                id: Math.random().toString(36).substr(2, 9),
                originalBase64: base64,
                resultBase64: null,
                boxes: [],
                status: 'IDLE',
                mimeType: file.type || 'image/png',
                width: img.naturalWidth,
                height: img.naturalHeight
              });
            };
            img.src = base64;
          };
          reader.readAsDataURL(file);
        });
      });

      Promise.all(readers).then(newImages => {
        const updatedList = [...imageList, ...newImages];
        setImageList(updatedList);
        if (status === 'IDLE' && updatedList.length > 0) {
          setCurrentIndex(0);
          setStatus('EDITING');
        }
      });
    }
  };

  const handleDeleteImage = (index: number) => {
    const newList = imageList.filter((_, i) => i !== index);
    setImageList(newList);
    if (newList.length === 0) {
      handleClearAll();
    } else if (currentIndex >= newList.length) {
      setCurrentIndex(newList.length - 1);
    }
    setContextMenu(null);
  };

  const handleClearAll = () => {
    setImageList([]);
    setCurrentIndex(0);
    setStatus('IDLE');
    setShowComparison(false);
    setErrorMsg(null);
    setImageSize({ width: 0, height: 0 });
    if (fileInputRef.current) fileInputRef.current.value = '';
    setContextMenu(null);
  };

  const processSingle = async (index: number) => {
    const target = imageList[index];
    if (!target) return;
    setImageList(prev => prev.map((img, i) => i === index ? { ...img, status: 'PROCESSING' } : img));
    try {
      const result = await removeWatermarks(target.originalBase64, target.boxes, target.mimeType, config);
      setImageList(prev => prev.map((img, i) => i === index ? { ...img, resultBase64: result, status: 'COMPLETED' } : img));
    } catch (err: any) {
      setImageList(prev => prev.map((img, i) => i === index ? { ...img, status: 'ERROR' } : img));
      setErrorMsg(`图片 ${index + 1} 处理失败`);
    }
  };

  const handleProcessAll = async () => {
    setStatus('BATCH_PROCESSING');
    for (let i = 0; i < imageList.length; i++) {
      if (imageList[i].status !== 'COMPLETED' || imageList[i].boxes.length > 0) {
        await processSingle(i);
      }
    }
    setStatus('EDITING');
  };

  const updateBoxes = (newBoxes: React.SetStateAction<Box[]>) => {
    setImageList(prev => prev.map((img, i) => {
      if (i === currentIndex) {
        return { ...img, boxes: typeof newBoxes === 'function' ? newBoxes(img.boxes) : newBoxes };
      }
      return img;
    }));
  };

  const undoLastBox = () => {
    if (!activeImage || activeImage.boxes.length === 0) return;
    updateBoxes(prev => prev.slice(0, -1));
  };

  const onContextMenu = (e: React.MouseEvent, index: number) => {
    e.preventDefault();
    setContextMenu({
      x: e.clientX,
      y: e.clientY,
      show: true,
      targetIdx: index
    });
  };

  const handleDownloadSingle = () => {
    if (activeImage && activeImage.resultBase64) {
      const link = document.createElement('a');
      link.href = activeImage.resultBase64;
      link.download = `mingye_processed_${activeImage.id}.png`;
      link.click();
    }
  };

  const handleDownloadAll = () => {
    imageList.forEach((img, idx) => {
      if (img.resultBase64) {
        const link = document.createElement('a');
        link.href = img.resultBase64;
        link.download = `mingye_batch_${idx + 1}.png`;
        link.click();
      }
    });
  };

  return (
    <div className="min-h-screen flex flex-col items-center bg-[#030712] text-gray-100 p-4 md:p-8 select-none">
      {/* Header */}
      <header className="w-full max-w-7xl flex justify-between items-center mb-8">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 tech-gradient rounded-xl flex items-center justify-center shadow-lg shadow-blue-500/20 text-white font-bold text-xl">
            明
          </div>
          <h2 className="text-2xl font-bold bg-clip-text text-transparent bg-gradient-to-r from-white to-gray-400">
            明野图片去水印工具
          </h2>
        </div>
        <button 
          onClick={() => fileInputRef.current?.click()}
          className="px-6 py-2 rounded-xl bg-blue-600/10 border border-blue-500/30 hover:bg-blue-600/20 transition-all text-sm text-blue-400 font-bold flex items-center gap-2"
        >
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path d="M12 4v16m8-8H4" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>
          导入素材
        </button>
      </header>

      <main className="w-full max-w-7xl flex-grow flex flex-col lg:flex-row gap-8 min-h-0">
        {/* Workspace */}
        <div className="flex-grow flex flex-col gap-6 lg:w-3/4 min-h-0">
          <div 
            className={`relative glass-panel rounded-3xl overflow-hidden h-[65vh] bg-black/50 shadow-2xl flex items-center justify-center transition-all duration-700 ${isManualSelecting && activeImage ? 'ring-1 ring-blue-500/20' : ''}`}
            onContextMenu={(e) => activeImage && onContextMenu(e, currentIndex)}
          >
            {activeImage ? (
              <div className="relative w-full h-full flex items-center justify-center p-4">
                {activeImage.resultBase64 && showComparison ? (
                  <ComparisonView 
                    before={activeImage.originalBase64} 
                    after={activeImage.resultBase64} 
                    className="w-full h-full rounded-xl"
                  />
                ) : (
                  <div className="relative inline-block" style={{ maxWidth: '100%', maxHeight: '100%' }}>
                    <img 
                      ref={imgRef}
                      src={activeImage.resultBase64 || activeImage.originalBase64} 
                      className="max-w-full max-h-[60vh] object-contain shadow-2xl rounded-sm"
                      alt="WorkArea"
                      draggable={false}
                      onLoad={handleImageLoad}
                    />
                    {imageSize.width > 0 && !showComparison && (
                      <BoxLayer 
                        boxes={activeImage.boxes}
                        setBoxes={updateBoxes}
                        containerWidth={imageSize.width}
                        containerHeight={imageSize.height}
                        active={isManualSelecting && activeImage.status !== 'PROCESSING'}
                      />
                    )}
                    {activeImage.status === 'PROCESSING' && (
                      <div className="absolute inset-0 bg-black/60 backdrop-blur-md flex flex-col items-center justify-center z-50 rounded-sm">
                        <div className="w-12 h-12 border-2 border-blue-500/20 border-t-blue-500 rounded-full animate-spin mb-4"></div>
                        <p className="text-blue-400 text-[10px] font-black tracking-widest uppercase">Pixel Reconstructing</p>
                      </div>
                    )}
                  </div>
                )}

                {activeImage.resultBase64 && (
                  <div className="absolute top-6 left-1/2 -translate-x-1/2 flex bg-black/80 backdrop-blur-xl rounded-full p-1 border border-white/5 z-40 shadow-2xl scale-90">
                    <button onClick={() => setShowComparison(false)} className={`px-6 py-2 rounded-full text-[10px] font-black transition-all ${!showComparison ? 'bg-blue-600 text-white' : 'text-gray-500'}`}>RESULT</button>
                    <button onClick={() => setShowComparison(true)} className={`px-6 py-2 rounded-full text-[10px] font-black transition-all ${showComparison ? 'bg-blue-600 text-white' : 'text-gray-500'}`}>COMPARE</button>
                    <div className="w-px h-4 bg-white/10 mx-1 self-center"></div>
                    <button 
                      onClick={handleDownloadSingle}
                      className="px-6 py-2 rounded-full text-[10px] font-black text-emerald-400 hover:text-emerald-300 transition-all flex items-center gap-2"
                    >
                      <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"/></svg>
                      DOWNLOAD
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <div onClick={() => fileInputRef.current?.click()} className="flex flex-col items-center gap-6 cursor-pointer group opacity-40 hover:opacity-100 transition-opacity p-20">
                <div className="w-20 h-20 rounded-full bg-blue-500/5 flex items-center justify-center border border-blue-500/10 group-hover:scale-110 transition-transform">
                  <svg className="w-10 h-10 text-blue-500" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path d="M12 6v6m0 0v6m0-6h6m-6 0H6" strokeWidth="2" strokeLinecap="round"/></svg>
                </div>
                <div className="text-center font-mono text-[10px] tracking-widest text-gray-500">WAITING_FOR_DATA_INPUT</div>
              </div>
            )}
          </div>

          {/* Gallery Bar */}
          <div className="flex gap-4 overflow-x-auto pb-4 scrollbar-hide">
            {imageList.map((img, idx) => (
              <div 
                key={img.id}
                onClick={() => {setCurrentIndex(idx); setShowComparison(false);}}
                onContextMenu={(e) => onContextMenu(e, idx)}
                className={`flex-shrink-0 w-24 h-16 rounded-xl overflow-hidden border-2 transition-all cursor-pointer relative ${currentIndex === idx ? 'border-blue-500 scale-105' : 'border-white/5 opacity-40'}`}
              >
                <img src={img.originalBase64} className="w-full h-full object-cover" alt="t" />
                {img.status === 'COMPLETED' && <div className="absolute top-1 right-1 w-2 h-2 bg-emerald-500 rounded-full shadow-lg shadow-emerald-500/50"></div>}
              </div>
            ))}
          </div>
        </div>

        {/* Sidebar */}
        <aside className="w-full lg:w-1/4 flex flex-col gap-6">
          <div className="glass-panel rounded-3xl p-6 flex flex-col gap-8">
            <section>
              <h3 className="text-[10px] font-black text-blue-500 uppercase tracking-widest mb-6">Algorithm Config</h3>
              <div className="space-y-6">
                <div>
                  <div className="flex justify-between text-[9px] mb-2 text-gray-500"><span>强度</span><span>{config.intensity}%</span></div>
                  <input type="range" min="1" max="100" value={config.intensity} onChange={(e) => setConfig(prev => ({ ...prev, intensity: parseInt(e.target.value) }))} className="w-full accent-blue-500 bg-white/5 h-1 rounded-full appearance-none" />
                </div>
                <div>
                  <div className="flex justify-between text-[9px] mb-2 text-gray-500"><span>平滑</span><span>{config.smoothness}%</span></div>
                  <input type="range" min="1" max="100" value={config.smoothness} onChange={(e) => setConfig(prev => ({ ...prev, smoothness: parseInt(e.target.value) }))} className="w-full accent-blue-500 bg-white/5 h-1 rounded-full appearance-none" />
                </div>
              </div>
            </section>

            <section className="space-y-3">
              <button onClick={() => setIsManualSelecting(!isManualSelecting)} className={`w-full flex items-center justify-between p-4 rounded-2xl border transition-all ${isManualSelecting ? 'bg-blue-600/10 border-blue-600/40 text-blue-400' : 'bg-white/5 border-white/5 text-gray-500'}`}>
                <span className="text-xs font-bold">手动框选模式</span>
                <div className={`w-1.5 h-1.5 rounded-full ${isManualSelecting ? 'bg-blue-400 shadow-[0_0_8px_rgba(59,130,246,0.8)]' : 'bg-gray-700'}`}></div>
              </button>
              <button onClick={() => setConfig(prev => ({ ...prev, smartMode: !prev.smartMode }))} className={`w-full flex items-center justify-between p-4 rounded-2xl border transition-all ${config.smartMode ? 'bg-purple-600/10 border-purple-600/40 text-purple-400' : 'bg-white/5 border-white/5 text-gray-500'}`}>
                <span className="text-xs font-bold">AI 智能辅助</span>
                <div className={`w-1.5 h-1.5 rounded-full ${config.smartMode ? 'bg-purple-400 shadow-[0_0_8px_rgba(168,85,247,0.8)]' : 'bg-gray-700'}`}></div>
              </button>
              
              {/* 新增撤销按钮 */}
              <button 
                onClick={undoLastBox} 
                disabled={!activeImage || activeImage.boxes.length === 0}
                className="w-full flex items-center justify-center gap-2 p-3 rounded-2xl border border-white/5 bg-white/5 text-gray-400 hover:text-white hover:border-white/10 transition-all disabled:opacity-20 active:scale-95"
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path d="M3 10h10a8 8 0 018 8v2M3 10l6 6m-6-6l6-6" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
                </svg>
                <span className="text-xs font-bold">撤销上一步框选</span>
              </button>
            </section>

            <section className="pt-6 border-t border-white/5 space-y-3">
              <button 
                onClick={handleProcessAll}
                disabled={imageList.length === 0 || status === 'BATCH_PROCESSING'}
                className="w-full py-4 rounded-2xl tech-gradient text-white font-black text-xs uppercase tracking-widest disabled:opacity-20 transition-all active:scale-[0.98]"
              >
                {status === 'BATCH_PROCESSING' ? 'Processing...' : 'Run Reconstruction'}
              </button>
              
              <button 
                onClick={handleDownloadAll}
                disabled={!imageList.some(img => img.status === 'COMPLETED')}
                className="w-full py-4 rounded-2xl bg-emerald-600/10 border border-emerald-600/20 text-emerald-400 font-bold text-xs uppercase tracking-widest disabled:opacity-20 transition-all hover:bg-emerald-600/20 flex items-center justify-center gap-2"
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path d="M4 16v1a3 3 0 003 3h10a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/></svg>
                Batch Download
              </button>

              <button 
                onClick={handleClearAll}
                disabled={imageList.length === 0}
                className="w-full py-3 rounded-2xl bg-red-600/10 border border-red-600/20 text-red-500 font-bold text-[10px] tracking-widest uppercase hover:bg-red-600/20 transition-all"
              >
                Reset WorkSpace
              </button>
            </section>
          </div>
        </aside>
      </main>

      {/* 右键菜单组件 */}
      {contextMenu && (
        <div 
          className="fixed z-[999] glass-panel p-1 rounded-xl shadow-2xl border border-white/10 flex flex-col min-w-[120px]"
          style={{ top: contextMenu.y, left: contextMenu.x }}
          onClick={(e) => e.stopPropagation()}
        >
          <button 
            onClick={() => handleDeleteImage(contextMenu.targetIdx)}
            className="flex items-center gap-3 px-4 py-2 hover:bg-red-500/20 text-red-400 rounded-lg transition-colors text-xs font-bold"
          >
            <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" strokeWidth="2"/></svg>
            删除此图片
          </button>
        </div>
      )}

      <input type="file" ref={fileInputRef} className="hidden" multiple accept="image/*" onChange={handleFileUpload} />
      
      <footer className="mt-12 py-6 border-t border-white/5 w-full max-w-7xl flex justify-center text-[8px] font-mono text-gray-700 tracking-[0.5em] uppercase">
        System Status: Operational // Engine: Gemini 2.5 Flash
      </footer>
    </div>
  );
};

export default App;
