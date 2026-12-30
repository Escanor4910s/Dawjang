// src/components/SplashScreen.tsx
// Précharge supprimée : l'application web s'affiche immédiatement sans écran d'attente artificiel.
import { useEffect } from "react";

interface SplashScreenProps {
  onFinish?: () => void;
}

export const SplashScreen = ({ onFinish }: SplashScreenProps) => {
  useEffect(() => {
    onFinish?.();
  }, [onFinish]);
  return null;
};

export default SplashScreen;
