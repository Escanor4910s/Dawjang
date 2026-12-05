// src/components/SplashScreen.tsx
import { motion, AnimatePresence } from "framer-motion";
import { useEffect, useState } from "react";
import {
  DawJangDragonIcon,
  DawJangWordmark,
} from "@/components/landing/HippocampusLogo";

interface SplashScreenProps {
  onFinish: () => void;
}

export const SplashScreen = ({ onFinish }: SplashScreenProps) => {
  const [isVisible, setIsVisible] = useState(true);

  useEffect(() => {
    let finishTimer: ReturnType<typeof setTimeout> | null = null;
    const timer = setTimeout(() => {
      setIsVisible(false);
      finishTimer = setTimeout(onFinish, 650);
    }, 1500);
    return () => {
      clearTimeout(timer);
      if (finishTimer) clearTimeout(finishTimer);
    };
  }, [onFinish]);

  return (
    <AnimatePresence>
      {isVisible && (
        <motion.div
          key="splash"
          initial={{ opacity: 1 }}
          exit={{ opacity: 0, y: -16 }}
          transition={{ duration: 0.65, ease: [0.22, 1, 0.36, 1] }}
          className="fixed inset-0 z-[100] flex flex-col items-center justify-center bg-[#FAF9F5] dark:bg-[#0D0D0C] overflow-hidden"
        >
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.65, ease: [0.22, 1, 0.36, 1] }}
            className="relative z-10 flex flex-col items-center gap-5"
          >
            <div className="relative flex items-center justify-center w-20 h-20 rounded-2xl border border-[#141413]/12 dark:border-white/15 bg-white dark:bg-[#161513] shadow-[0_20px_50px_-20px_rgba(20,20,19,0.25)]">
              <DawJangDragonIcon className="w-12 h-12 text-[#141413] dark:text-[#FAF9F5]" />
            </div>

            <div className="flex flex-col items-center gap-2.5">
              <DawJangWordmark size="lg" />
              <div className="h-[2px] w-28 overflow-hidden rounded-full bg-[#141413]/10 dark:bg-white/10">
                <motion.div
                  initial={{ x: "-100%" }}
                  animate={{ x: "0%" }}
                  transition={{ duration: 1.35, ease: [0.22, 1, 0.36, 1] }}
                  className="h-full w-full bg-[#C96442]"
                />
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

export default SplashScreen;
