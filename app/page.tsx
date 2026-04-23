"use client";

import { useEffect, useRef, useState } from "react";
import confetti from "canvas-confetti";

const COLORS = {
  lightRed: "#ff9999",
  lightOrange: "#ffcc99",
  lightYellow: "#ffff99",
  lightBlue: "#99ccff",
  lightGreen: "#99ff99",
  lightPurple: "#cc99ff",
};

// 구글 앱스 스크립트(GAS) URL은 .env.local 파일의 NEXT_PUBLIC_GOOGLE_SHEET_URL 환경변수를 사용합니다.
const GOOGLE_SHEET_URL = process.env.NEXT_PUBLIC_GOOGLE_SHEET_URL || "";

export default function BreakoutGame() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  
  const [gameState, setGameState] = useState<"start" | "name_input" | "playing" | "won" | "lost">("start");
  const [livesState, setLivesState] = useState(3);
  const [clearTime, setClearTime] = useState(0);
  const [top3, setTop3] = useState<{name: string, time: string}[]>([]);
  const [rankingLoading, setRankingLoading] = useState(false);
  
  const formatTime = (totalSeconds: number) => {
    if (isNaN(totalSeconds) || totalSeconds < 0) totalSeconds = 0;
    const m = Math.floor(totalSeconds / 60).toString().padStart(2, '0');
    const s = Math.floor(totalSeconds % 60).toString().padStart(2, '0');
    return `${m}:${s}`;
  };
  
  // Pause states
  const [isPaused, setIsPaused] = useState(false);
  const isPausedRef = useRef(false);
  
  // Player state
  const [playerName, setPlayerName] = useState("");
  
  // Audio state
  const audioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    // Initial audio setup
    audioRef.current = new Audio("/Hyper_Speed_Run.mp3");
    audioRef.current.loop = true;
    audioRef.current.volume = 0.2; // Set a moderate volume

    return () => {
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    if (!audioRef.current) return;

    if (gameState === "playing" && !isPaused) {
      // Browsers often require interaction; since startGame is a click event, this should work.
      audioRef.current.play().catch(err => console.log("Audio play failed:", err));
    } else {
      audioRef.current.pause();
    }
  }, [gameState, isPaused]);

  useEffect(() => {
    isPausedRef.current = isPaused;
  }, [isPaused]);

  const goToNameInput = () => {
    setGameState("name_input");
    setIsPaused(false);
  };

  const startGame = () => {
    if (!playerName.trim()) {
      alert("이름을 입력해주세요!");
      return;
    }
    setGameState("playing");
    setLivesState(3);
    setIsPaused(false);
  };

  const quitGame = () => {
    setGameState("start");
    setIsPaused(false);
    setPlayerName("");
  };

  useEffect(() => {
    if (gameState === "won") {
      const duration = 5 * 1000;
      const animationEnd = Date.now() + duration;
      const defaults = { startVelocity: 30, spread: 360, ticks: 60, zIndex: 0 };

      const randomInRange = (min: number, max: number) => {
        return Math.random() * (max - min) + min;
      }

      const interval: any = setInterval(function() {
        const timeLeft = animationEnd - Date.now();

        if (timeLeft <= 0) {
          return clearInterval(interval);
        }

        const particleCount = 50 * (timeLeft / duration);
        // since particles fall down, start a bit higher than random
        confetti({ ...defaults, particleCount, origin: { x: randomInRange(0.1, 0.3), y: Math.random() - 0.2 } });
        confetti({ ...defaults, particleCount, origin: { x: randomInRange(0.7, 0.9), y: Math.random() - 0.2 } });
      }, 250);
    }
  }, [gameState]);

  useEffect(() => {
    if (gameState !== "playing") return;

    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let animationFrameId: number;

    const colorsArray: string[] = [];
    for (let i = 0; i < 12; i++) colorsArray.push(COLORS.lightRed);
    const otherColors = [
      COLORS.lightOrange, 
      COLORS.lightYellow, 
      COLORS.lightBlue, 
      COLORS.lightGreen, 
      COLORS.lightPurple
    ];
    for (let i = 0; i < 28; i++) {
      colorsArray.push(otherColors[Math.floor(Math.random() * otherColors.length)]);
    }

    // Shuffle colors
    for (let i = colorsArray.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [colorsArray[i], colorsArray[j]] = [colorsArray[j], colorsArray[i]];
    }

    const blockWidth = 75;
    const blockHeight = 22;
    const blockPadding = 20;
    const blockOffsetTop = 90;
    const blockOffsetLeft = 30;

    const blocks: {
      x: number;
      y: number;
      width: number;
      height: number;
      color: string;
      status: number;
    }[] = [];
    
    let idx = 0;
    for (let r = 0; r < 5; r++) {
      for (let c = 0; c < 8; c++) {
        blocks.push({
          x: blockOffsetLeft + c * (blockWidth + blockPadding),
          y: blockOffsetTop + r * (blockHeight + blockPadding),
          width: blockWidth,
          height: blockHeight,
          color: colorsArray[idx],
          status: 1
        });
        idx++;
      }
    }

    const paddle = {
      width: 120,
      height: 12,
      x: (canvas.width - 120) / 2,
      y: canvas.height - 40,
      speed: 8,
      dx: 0
    };

    const ball = {
      x: canvas.width / 2,
      y: canvas.height - 60,
      radius: 8,
      speed: 4,
      dx: 4,
      dy: -4
    };

    let lives = 3;
    setLivesState(lives);
    let redBlocksDestroyed = 0;
    
    // We adjust startTime based on pause duration so time reflects actual play time
    let startTime = 0;
    let totalPausedTime = 0;
    let pauseBeginTime = 0;
    let wasPaused = false;
    
    let countdownVal = 3;
    let countdownStart = Date.now();

    const keys = { ArrowRight: false, ArrowLeft: false };

    const keydown = (e: KeyboardEvent) => {
      if (["ArrowLeft", "ArrowRight", "Left", "Right"].includes(e.key)) {
        e.preventDefault();
      }
      if (e.key === "ArrowRight" || e.key === "Right") keys.ArrowRight = true;
      if (e.key === "ArrowLeft" || e.key === "Left") keys.ArrowLeft = true;
    };

    const keyup = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight" || e.key === "Right") keys.ArrowRight = false;
      if (e.key === "ArrowLeft" || e.key === "Left") keys.ArrowLeft = false;
    };

    window.addEventListener("keydown", keydown, { passive: false });
    window.addEventListener("keyup", keyup);

    // Mobile Touch Support
    const handleTouch = (e: TouchEvent) => {
      e.preventDefault();
      if (e.touches.length > 0) {
        const touch = e.touches[0];
        const rect = canvas.getBoundingClientRect();
        
        // Calculate relative position (0 to 1)
        const relativeX = (touch.clientX - rect.left) / rect.width;
        // Translate to internal canvas coordinate (800 width)
        const newPaddleX = relativeX * canvas.width - (paddle.width / 2);
        
        // Clamp values
        paddle.x = Math.max(0, Math.min(canvas.width - paddle.width, newPaddleX));
      }
    };

    canvas.addEventListener("touchstart", handleTouch, { passive: false });
    canvas.addEventListener("touchmove", handleTouch, { passive: false });

    const playHitSound = (freq = 440, type: OscillatorType = "sine") => {
      try {
        const audioCtx = new (window.AudioContext || (window as any).webkitAudioContext)();
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        
        osc.type = type;
        osc.frequency.setValueAtTime(freq, audioCtx.currentTime);
        
        gain.gain.setValueAtTime(0.1, audioCtx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + 0.1);
        
        osc.connect(gain);
        gain.connect(audioCtx.destination);
        
        osc.start();
        osc.stop(audioCtx.currentTime + 0.1);
      } catch (e) {
        console.error("Sound play error", e);
      }
    };

    const drawBall = () => {
      ctx.beginPath();
      ctx.arc(ball.x, ball.y, ball.radius, 0, Math.PI * 2);
      ctx.fillStyle = "#ffffff";
      ctx.shadowBlur = 10;
      ctx.shadowColor = "#ffffff";
      ctx.fill();
      ctx.closePath();
      ctx.shadowBlur = 0; 
    };

    const drawPaddle = () => {
      ctx.beginPath();
      ctx.roundRect(paddle.x, paddle.y, paddle.width, paddle.height, 6);
      ctx.fillStyle = "#ffffff";
      ctx.shadowBlur = 12;
      ctx.shadowColor = "#ffffff";
      ctx.fill();
      ctx.closePath();
      ctx.shadowBlur = 0;
    };

    const drawBlocks = () => {
      blocks.forEach(b => {
        if (b.status === 1) {
          ctx.beginPath();
          ctx.roundRect(b.x, b.y, b.width, b.height, 4);
          ctx.fillStyle = b.color;
          ctx.shadowBlur = 10;
          ctx.shadowColor = b.color;
          ctx.fill();
          ctx.closePath();
        }
      });
      ctx.shadowBlur = 0;
    };

    const movePaddle = () => {
      if (keys.ArrowRight && paddle.x < canvas.width - paddle.width) {
        paddle.x += paddle.speed;
        if(paddle.x > canvas.width - paddle.width) paddle.x = canvas.width - paddle.width;
      } else if (keys.ArrowLeft && paddle.x > 0) {
        paddle.x -= paddle.speed;
        if(paddle.x < 0) paddle.x = 0;
      }
    };

    const moveBall = () => {
      ball.x += ball.dx;
      ball.y += ball.dy;

      // Wall collision (side walls)
      if (ball.x + ball.radius > canvas.width || ball.x - ball.radius < 0) {
        ball.dx *= -1;
        ball.x = ball.x - ball.radius < 0 ? ball.radius : canvas.width - ball.radius;
      }

      // Ceiling collision
      if (ball.y - ball.radius < 0) {
        ball.dy *= -1;
        ball.y = ball.radius;
      }

      // Paddle collision
      if (
        ball.dy > 0 && 
        ball.y + ball.radius > paddle.y &&
        ball.y - ball.radius < paddle.y + paddle.height &&
        ball.x > paddle.x &&
        ball.x < paddle.x + paddle.width
      ) {
        // Only bounce if falling downwards and roughly hits the top surface
        if (ball.y < paddle.y + paddle.height / 2) {
          let hitPoint = ball.x - (paddle.x + paddle.width / 2);
          hitPoint = hitPoint / (paddle.width / 2); // -1 to 1
          
          let angle = hitPoint * (Math.PI / 3); // max 60 degrees bounce
          
          ball.speed = Math.min(ball.speed + 0.05, 7); 
          ball.dx = ball.speed * Math.sin(angle);
          ball.dy = -ball.speed * Math.cos(angle);
          
          ball.y = paddle.y - ball.radius;
          playHitSound(523.25, "triangle"); // C5 note for paddle hit
        }
      }

      // Block collision
      let hitBlock = false;
      for (let i = 0; i < blocks.length; i++) {
        let b = blocks[i];
        if (b.status === 1) {
          if (
            ball.x + ball.radius > b.x &&
            ball.x - ball.radius < b.x + b.width &&
            ball.y + ball.radius > b.y &&
            ball.y - ball.radius < b.y + b.height
          ) {
            b.status = 0;
            hitBlock = true;
            
            if (b.color === COLORS.lightRed) {
              redBlocksDestroyed++;
              playHitSound(880, "square"); // Higher pitched square wave for target red blocks
            } else {
              playHitSound(659.25, "sine"); // E5 note for normal blocks
            }

            const overlapLeft = ball.x + ball.radius - b.x;
            const overlapRight = b.x + b.width - (ball.x - ball.radius);
            const overlapTop = ball.y + ball.radius - b.y;
            const overlapBottom = b.y + b.height - (ball.y - ball.radius);

            const minOverlap = Math.min(overlapLeft, overlapRight, overlapTop, overlapBottom);

            if (minOverlap === overlapLeft || minOverlap === overlapRight) {
              ball.dx *= -1;
            } else {
              ball.dy *= -1;
            }
            break; 
          }
        }
      }

      // Floor collision (Fail condition)
      if (!hitBlock && ball.y + ball.radius > canvas.height) {
        lives--;
        setLivesState(lives);
        if (lives <= 0) {
          setGameState("lost");
        } else {
          // Reset positions
          ball.x = canvas.width / 2;
          ball.y = canvas.height - 60;
          paddle.x = (canvas.width - paddle.width) / 2;
          
          // Randomize start angle slightly
          const startAngle = (Math.random() * 0.4 - 0.2); 
          ball.speed = 4;
          ball.dx = ball.speed * Math.sin(startAngle);
          ball.dy = -ball.speed * Math.cos(startAngle);
        }
      }
    };

    const checkWin = () => {
      if (redBlocksDestroyed >= 3) {
        const endTime = Date.now();
        const finalTime = (endTime - startTime - totalPausedTime) / 1000;
        setClearTime(finalTime);
        setGameState("won");

        // 승리 시에만 구글 시트로 전송
        if (GOOGLE_SHEET_URL) {
          setRankingLoading(true);
          fetch(GOOGLE_SHEET_URL, {
            method: "POST",
            mode: "no-cors",
            body: JSON.stringify({
              name: playerName,
              time: finalTime.toFixed(2)
            })
          }).then(() => {
            // 구글 시트에 저장된 이후 GET 요청으로 Top 3 불러오기
            setTimeout(() => {
              fetch(GOOGLE_SHEET_URL + "?action=getTop3")
                .then(res => res.json())
                .then(data => {
                  if (data && data.top3) {
                    setTop3(data.top3);
                  }
                  setRankingLoading(false);
                })
                .catch(err => {
                  console.error("리더보드 로드 실패:", err);
                  setRankingLoading(false);
                });
            }, 2000); 
          }).catch(err => {
            console.error("데이터 전송 실패:", err);
            setRankingLoading(false);
          });
        }
      }
    };

    const draw = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      drawBlocks();
      drawPaddle();
      drawBall();
      
      // Draw Canvas Native HUD
      ctx.font = "bold 24px sans-serif";
      ctx.fillStyle = "#ffffff";
      ctx.textBaseline = "top";
      ctx.shadowBlur = 10;
      ctx.shadowColor = "rgba(0,0,0,0.8)";
      
      ctx.textAlign = "left";
      ctx.fillText(`목표 파괴: ${redBlocksDestroyed} / 3`, 20, 20);
      
      ctx.textAlign = "right";
      ctx.fillText(`생명: ${lives}`, canvas.width - 20, 20);

      // Center Timer HUD
      let displaySeconds = 0;
      if (startTime > 0) {
        displaySeconds = (Date.now() - startTime - totalPausedTime) / 1000;
      }
      ctx.textAlign = "center";
      ctx.fillStyle = "#a8b1ff"; // Light purple-blue for timer
      ctx.fillText(`시간: ${formatTime(displaySeconds)}`, canvas.width / 2, 20);
      
      ctx.shadowBlur = 0;
      
      if (isPausedRef.current) {
        // Draw overlay shadow effect on canvas for pause
        ctx.fillStyle = "rgba(0,0,0,0.4)";
        ctx.fillRect(0, 0, canvas.width, canvas.height);
      }
    };

    const update = () => {
      // Avoid continuing if state changed
      if (lives <= 0 || redBlocksDestroyed >= 3) return;

      // Handle countdown before game starts
      if (countdownVal > -1) {
        let elapsed = Date.now() - countdownStart;
        if (elapsed >= 1000) {
          countdownVal--;
          countdownStart = Date.now();
        }
        
        draw(); // draw the paddle, ball, blocks stationary
        
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.shadowBlur = 30;
        ctx.shadowColor = "rgba(0,0,0,0.8)";
        
        if (countdownVal > 0) {
          ctx.font = "900 140px sans-serif";
          ctx.fillStyle = "#ffffff";
          ctx.fillText(countdownVal.toString(), canvas.width / 2, canvas.height / 2 + 10);
        } else {
          ctx.font = "900 90px sans-serif";
          let gradient = ctx.createLinearGradient(0, canvas.height/2 - 60, 0, canvas.height/2 + 60);
          gradient.addColorStop(0, "#ffd6d6");
          gradient.addColorStop(1, "#d4b3ff");
          ctx.fillStyle = gradient;
          ctx.fillText("게임 시작!", canvas.width / 2, canvas.height / 2 + 10);
        }
        
        ctx.shadowBlur = 0;
        animationFrameId = requestAnimationFrame(update);
        return;
      }

      if (startTime === 0) {
        startTime = Date.now();
      }

      // Handle pause timing
      if (isPausedRef.current) {
        if (!wasPaused) {
          pauseBeginTime = Date.now();
          wasPaused = true;
        }
      } else {
        if (wasPaused) {
          totalPausedTime += (Date.now() - pauseBeginTime);
          wasPaused = false;
        }
        movePaddle();
        moveBall();
        checkWin();
      }

      draw();

      if (lives > 0 && redBlocksDestroyed < 3) {
        animationFrameId = requestAnimationFrame(update);
      }
    };

    update();

    return () => {
      cancelAnimationFrame(animationFrameId);
      window.removeEventListener("keydown", keydown);
      window.removeEventListener("keyup", keyup);
      canvas.removeEventListener("touchstart", handleTouch);
      canvas.removeEventListener("touchmove", handleTouch);
    };
  }, [gameState]);

  return (
    <div className="min-h-screen bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-indigo-900 via-gray-900 to-black flex flex-col items-center justify-center p-2 md:p-4 font-sans text-white">
      {/* Header Info */}
      <div className={`flex flex-col justify-center items-center text-center transition-all duration-500 ${gameState === 'start' || gameState === 'name_input' ? 'mt-4 mb-6' : 'mt-0 mb-2'}`}>
        <img 
          src="/inu.jpg" 
          alt="INU Mascot" 
          className={`${gameState === 'start' || gameState === 'name_input' ? 'w-64 md:w-80 mb-4' : 'w-20 md:w-24 mb-1'} h-auto drop-shadow-2xl hover:scale-105 transition-all duration-500`} 
        />
        <h1 className={`${gameState === 'start' || gameState === 'name_input' ? 'text-6xl md:text-7xl' : 'text-3xl md:text-4xl'} font-black tracking-tight text-transparent bg-clip-text bg-gradient-to-r from-blue-400 to-indigo-500 mb-1 drop-shadow-xl mt-0 transition-all duration-500`}>
          INU 벽돌깨기
        </h1>
        {(gameState === 'start' || gameState === 'name_input') && (
          <p className="text-gray-300 text-lg font-medium tracking-wide">
            Destroy 3 <span className="text-[#ff9999] font-bold drop-shadow-[0_0_5px_rgba(255,153,153,0.8)]">Light Red</span> blocks to win!
          </p>
        )}
      </div>

      {/* Main flow items when not playing */}
      {(gameState === "start" || gameState === "name_input") && (
        <div className="flex flex-col items-center justify-center w-full max-w-sm">
          {gameState === "start" && (
            <button 
              onClick={goToNameInput}
              className="w-full px-6 py-3 bg-gradient-to-r from-violet-600 hover:from-violet-500 to-fuchsia-600 hover:to-fuchsia-500 text-white font-bold uppercase tracking-wider rounded-2xl text-xl transition-all transform hover:scale-105 active:scale-95 shadow-[0_0_30px_-5px_rgba(167,139,252,0.6)] border border-white/20"
            >
              Start Game
            </button>
          )}

          {gameState === "name_input" && (
            <div className="w-full p-6 rounded-3xl bg-white/10 border border-white/20 shadow-2xl backdrop-blur-xl flex flex-col items-center">
              <h2 className="text-2xl font-black text-white mb-4 drop-shadow-md">플레이어 이름 입력</h2>
              <input 
                type="text" 
                value={playerName}
                onChange={(e) => setPlayerName(e.target.value)}
                placeholder="이름을 입력하세요"
                className="w-full bg-black/50 border border-indigo-500 text-white text-center text-lg rounded-xl px-4 py-2 mb-4 focus:outline-none focus:ring-2 focus:ring-indigo-400 font-medium"
                autoFocus
                onKeyDown={(e) => e.key === 'Enter' && startGame()}
              />
              <button 
                onClick={startGame}
                className="w-full px-6 py-3 bg-gradient-to-r from-blue-500 to-indigo-600 hover:from-blue-400 hover:to-indigo-500 text-white font-bold rounded-xl text-lg transition-all transform hover:scale-105 shadow-[0_0_20px_rgba(79,70,229,0.5)]"
              >
                Let's Go!
              </button>
            </div>
          )}
        </div>
      )}

      {/* Game Container: only render when actually in game states */}
      {["playing", "won", "lost"].includes(gameState) && (
        <div className="relative rounded-2xl overflow-hidden shadow-[0_0_50px_-12px_rgba(139,92,246,0.5)] backdrop-blur-md bg-white/5 border border-white/10 ring-1 ring-white/20 select-none">
          
          {/* HUD UI overlays on top of the canvas */}
          {/* Pause Button overlay on top of the canvas */}
          {(gameState === "playing" || isPaused) && (
            <div className="absolute top-4 right-[28%] z-10">
              <button 
                onClick={() => setIsPaused(!isPaused)}
                className="px-5 py-2 bg-white/10 hover:bg-white/20 border border-white/20 rounded-xl font-bold transition-all shadow-md backdrop-blur-sm"
              >
                {isPaused ? "Resume" : "Pause"}
              </button>
            </div>
          )}

          <canvas 
            ref={canvasRef} 
            width={800} 
            height={600} 
            className="block bg-black/40 w-full touch-none"
            style={{ maxWidth: '1000px', maxHeight: '66vh', aspectRatio: '4/3', objectFit: 'contain' }}
          />

          {/* Pause Overlay Menu */}
          {isPaused && (
            <div className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-black/5 backdrop-blur-sm">
              <div className="bg-black/60 p-8 rounded-2xl border border-white/10 shadow-2xl flex flex-col gap-4 text-center">
                <h2 className="text-4xl font-bold text-white mb-4 animate-pulse">PAUSED</h2>
                <button 
                  onClick={goToNameInput}
                  className="px-8 py-3 bg-indigo-600 hover:bg-indigo-500 text-white font-bold rounded-lg text-lg transition-colors border border-indigo-400 shadow-lg"
                >
                  다시 시작 (Restart)
                </button>
                <button 
                  onClick={quitGame}
                  className="px-8 py-3 bg-red-600 hover:bg-red-500 text-white font-bold rounded-lg text-lg transition-colors border border-red-400 shadow-lg"
                >
                  게임 종료 (Quit)
                </button>
              </div>
            </div>
          )}

          {/* Game Lost Overlay */}
          {gameState === "lost" && (
            <div className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-red-950/80 backdrop-blur-md">
              <h2 className="text-7xl font-black text-white drop-shadow-[0_0_30px_rgba(220,38,38,0.8)] mb-10 animate-bounce">
                게임 미션 실패
              </h2>
              <button 
                onClick={goToNameInput}
                className="px-8 py-4 bg-white/10 hover:bg-white/20 text-white font-bold rounded-full text-xl transition-all transform hover:scale-105 border border-red-500/50 shadow-[0_0_20px_rgba(220,38,38,0.4)]"
              >
                다시 시작 (Try Again)
              </button>
            </div>
          )}

          {/* Game Won Overlay */}
          {gameState === "won" && (
            <div className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-emerald-950/90 backdrop-blur-md">
              <h2 className="text-7xl font-black text-white drop-shadow-[0_0_30px_rgba(16,185,129,0.8)] mb-4 animate-pulse">
                미션 성공!
              </h2>
              <div className="bg-black/40 px-8 py-4 rounded-2xl mb-6 border border-emerald-500/50 shadow-lg">
                <p className="text-2xl text-emerald-200 mt-2 font-medium tracking-wide">
                  최종 기록: <span className="text-white text-5xl font-black ml-3 drop-shadow-[0_0_15px_rgba(255,255,255,0.5)]">{formatTime(clearTime)}</span>
                </p>
              </div>

              {/* Leaderboard Top 3 with Loading state */}
              <div className="w-full max-w-sm bg-white/10 rounded-xl p-5 mb-8 border border-white/20 shadow-2xl backdrop-blur-xl">
                <h4 className="text-2xl font-black text-yellow-300 text-center mb-4 drop-shadow-md flex items-center justify-center gap-2">
                  🏆 명예의 전당 Top 3 🏆
                </h4>
                
                {rankingLoading ? (
                  <div className="flex flex-col items-center py-6 gap-3">
                    <div className="w-10 h-10 border-4 border-yellow-500/30 border-t-yellow-300 rounded-full animate-spin"></div>
                    <p className="text-yellow-200/70 font-medium animate-pulse text-sm">최신 랭킹 불러오는 중...</p>
                  </div>
                ) : top3.length > 0 ? (
                  <div className="flex flex-col gap-3">
                    {top3.map((entry, idx) => (
                      <div key={idx} className={`flex justify-between items-center text-white bg-black/50 px-5 py-3 rounded-lg border ${idx === 0 ? 'border-yellow-500/50 shadow-[0_0_15px_rgba(234,179,8,0.2)]' : 'border-white/5'}`}>
                        <span className="font-bold text-xl">
                          {idx === 0 ? '🥇' : idx === 1 ? '🥈' : '🥉'} {idx + 1}위. {entry.name}
                        </span>
                        <span className="text-emerald-300 font-mono font-black text-xl drop-shadow-[0_0_8px_rgba(16,185,129,0.5)]">
                          {formatTime(parseFloat(entry.time))}
                        </span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-center text-gray-400 py-4 italic">기록을 불러올 수 없습니다.</p>
                )}
              </div>

              <button 
                onClick={goToNameInput}
                className="px-10 py-4 bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 text-white font-bold rounded-full text-xl transition-all transform hover:scale-105 shadow-[0_0_30px_rgba(16,185,129,0.5)] border border-white/20"
              >
                다시 가기 (Play Again)
              </button>
            </div>
          )}

        </div>
      )}

      {/* Developer Info Box (Button style) */}
      <div 
        className="fixed bottom-4 right-4 z-50 p-4 md:p-5 rounded-2xl bg-black/80 backdrop-blur-md border-2 border-indigo-500 shadow-[0_8px_30px_rgba(79,70,229,0.3)] text-right text-sm md:text-base 
                   cursor-pointer hover:bg-indigo-600 hover:border-indigo-300 hover:shadow-[0_10px_40px_rgba(99,102,241,0.6)] hover:-translate-y-1 transition-all duration-300 group"
        onClick={() => alert("개발자: 신소재공학과 202301378 노현우")}
      >
        <p className="text-gray-300 font-bold leading-relaxed tracking-wide group-hover:text-white transition-colors duration-300">
          과목명: <span className="text-white">AI코딩을활용한창의적앱개발</span><br />
          학과: <span className="text-white">신소재공학과</span><br />
          학번: <span className="text-indigo-300 group-hover:text-amber-300 font-mono transition-colors duration-300">202301378</span><br />
          이름: <span className="text-white font-black text-lg drop-shadow-md">노현우</span>
        </p>
      </div>
    </div>
  );
}
