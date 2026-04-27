# Stage 1: Build the React application
FROM node:22-slim AS build

WORKDIR /app

# Copy package.json and install dependencies
COPY package.json ./
# Since we don't have package-lock.json, we'll use npm install
RUN npm install

# Copy the rest of the frontend code
COPY . .

# Build the application
RUN npm run build

# Stage 2: Serve the application with Nginx
FROM nginx:alpine

# Copy custom nginx config
COPY nginx.conf /etc/nginx/conf.d/default.conf

# Copy the build output to Nginx's html directory
COPY --from=build /app/dist /usr/share/nginx/html

# Expose port 80
EXPOSE 80

# Start Nginx
CMD ["nginx", "-g", "daemon off;"]
