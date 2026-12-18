
const API_BASE = import.meta.env.VITE_API_URL || "";

export async function generateText(message: string) {
  const response = await fetch(`${API_BASE}/api/generate`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json"
    },
    body: JSON.stringify({ message })
  });

  if (!response.ok) {
    throw new Error("API request failed");
  }

  return response.json();
}

export async function removeBackground(image: string) {
  return image;
}

