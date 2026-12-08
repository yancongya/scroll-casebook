"""Feed an installed CPU Whisper model to the unmodified vid2md script."""
from functools import lru_cache
import runpy
import sys
import wave
import faster_whisper
import numpy as np

directory, script, *args=sys.argv[1:]
original=faster_whisper.WhisperModel


class LocalPcmModel:
    def __init__(self):
        self.model=original(directory,device="cpu",compute_type="int8",local_files_only=True,cpu_threads=2)

    def transcribe(self, path, *args, **kwargs):
        # vid2md already decoded/resampled to WAV. Pass PCM directly, avoiding
        # a second audio decoder and its PyAV version dependency.
        with wave.open(path,"rb") as wav:
            if (wav.getframerate(),wav.getnchannels(),wav.getsampwidth()) != (16000,1,2):
                raise ValueError("vid2md must supply 16 kHz mono PCM")
            audio=np.frombuffer(wav.readframes(wav.getnframes()),dtype="<i2").astype(np.float32)/32768.0
        return self.model.transcribe(audio,*args,**kwargs)


@lru_cache(maxsize=1)
def local_model():
    return LocalPcmModel()


faster_whisper.WhisperModel=lambda *a,**kw: local_model()
sys.argv=[script,*args]
runpy.run_path(script,run_name="__main__")
