FROM gotenberg/gotenberg:8

USER root

# Polices métriques compatibles Microsoft Office :
# Carlito = Calibri, Caladea = Cambria, Liberation = Arial / Times New Roman / Courier New
RUN apt-get update && apt-get install -y --no-install-recommends \
    fonts-crosextra-carlito \
    fonts-crosextra-caladea \
    fonts-liberation \
    fonts-dejavu-core \
    && fc-cache -f -v \
    && rm -rf /var/lib/apt/lists/*

USER gotenberg

CMD ["gotenberg", \
     "--api-port=3000", \
     "--api-timeout=120s", \
     "--api-body-limit=50MB", \
     "--api-enable-basic-auth", \
     "--api-disable-download-from", \
     "--webhook-disable", \
     "--chromium-disable-javascript"]
