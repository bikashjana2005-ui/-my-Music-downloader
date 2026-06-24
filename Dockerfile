# Use the official lightweight Python image
FROM python:3.10-slim

# Install FFmpeg (required for yt-dlp audio extraction)
RUN apt-get update && \
    apt-get install -y --no-install-recommends ffmpeg && \
    rm -rf /var/lib/apt/lists/*

# Allow statements and log messages to immediately appear in the Knative logs
ENV PYTHONUNBUFFERED True

# Set the working directory
WORKDIR /app

# Copy requirements.txt and install the Python dependencies
COPY requirements.txt ./
RUN pip install --no-cache-dir -r requirements.txt

# Copy local code to the container image
COPY . ./

# Run the web service on container startup.
# We configure Waitress to listen on all interfaces. Cloud Run uses the PORT environment variable.
CMD ["python", "server.py"]
