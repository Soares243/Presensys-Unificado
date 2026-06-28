import { Camera, Check, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";

export default function CameraCapture({ onCapture }: { onCapture: (dataUrl: string) => void }) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [photo, setPhoto] = useState("");
  const [error, setError] = useState("");
  const [cameraOpen, setCameraOpen] = useState(false);

  function stopCamera() {
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    setCameraOpen(false);
  }

  async function startCamera() {
    setError("");
    setPhoto("");
    onCapture("");

    stopCamera();
    setCameraOpen(true);

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: "user",
          width: { ideal: 640 },
          height: { ideal: 480 },
        },
        audio: false,
      });

      streamRef.current = stream;

      if (videoRef.current) {
        videoRef.current.srcObject = stream;
      }
    } catch {
      setCameraOpen(false);
      setError("Não foi possível acessar a câmera. Verifique as permissões do navegador.");
    }
  }

  function capture() {
    const video = videoRef.current;

    if (!video || !cameraOpen) return;

    const canvas = document.createElement("canvas");

    // Reduz o tamanho da imagem para não ultrapassar o limite do Firestore
    const maxWidth = 480;
    const maxHeight = 360;

    const videoWidth = video.videoWidth || 640;
    const videoHeight = video.videoHeight || 480;

    const scale = Math.min(maxWidth / videoWidth, maxHeight / videoHeight);

    canvas.width = Math.round(videoWidth * scale);
    canvas.height = Math.round(videoHeight * scale);

    const context = canvas.getContext("2d");

    if (!context) return;

    context.drawImage(video, 0, 0, canvas.width, canvas.height);

    // Gera a foto em Base64 comprimida
    const dataUrl = canvas.toDataURL("image/jpeg", 0.7);

    setPhoto(dataUrl);
    onCapture(dataUrl);
    stopCamera();
  }

  function clearPhoto() {
    setPhoto("");
    onCapture("");
    stopCamera();
  }

  useEffect(() => {
    if (videoRef.current && streamRef.current) {
      videoRef.current.srcObject = streamRef.current;
    }
  }, [cameraOpen]);

  useEffect(() => {
    return () => {
      streamRef.current?.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    };
  }, []);

  return (
    <div className="camera-box">
      {photo ? (
        <img src={photo} alt="Foto capturada" />
      ) : cameraOpen ? (
        <video ref={videoRef} autoPlay playsInline muted />
      ) : (
        <div className="camera-placeholder">
          <Camera size={54} />
        </div>
      )}

      {error ? <p className="error-text">{error}</p> : null}

      <div className="camera-actions">
        <button className="btn btn-secondary" type="button" onClick={() => void startCamera()}>
          <Camera size={16} /> Abrir câmera
        </button>

        <button className="btn btn-primary" disabled={!cameraOpen} type="button" onClick={capture}>
          <Check size={16} /> Capturar
        </button>

        {photo || cameraOpen ? (
          <button className="btn btn-ghost" type="button" onClick={clearPhoto}>
            <X size={16} /> Limpar
          </button>
        ) : null}
      </div>
    </div>
  );
}