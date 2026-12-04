FROM python:3.11-slim
WORKDIR /app
RUN pip install --no-cache-dir torch==2.7.1 --index-url https://download.pytorch.org/whl/cpu
RUN pip install --no-cache-dir transformers==4.53.3 sentencepiece==0.2.0 sacremoses==0.1.1
RUN python -c "from transformers import MarianMTModel, MarianTokenizer; name='Helsinki-NLP/opus-mt-ROMANCE-en'; MarianTokenizer.from_pretrained(name); MarianMTModel.from_pretrained(name)"
ENV HF_HUB_OFFLINE=1
COPY service.py .
CMD ["python", "service.py"]
