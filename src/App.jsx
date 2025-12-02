import React, { useState, useCallback, useRef } from 'react';
import {
  Loader2,
  Upload,
  TextSelect,
  Lightbulb,
  Image,
  X,
  ArrowRight,
  CheckCircle,
  AlertCircle,
  RotateCcw,
  FileImage,
  Eye,
  Download
} from 'lucide-react';

// API Configuration
const API_KEY = "AIzaSyACHTL6V3-cwexlUjOHFKa9vuC4cfXu4RM";
const MODEL_NAME = "gemini-2.5-flash-preview-09-2025";
const API_URL = `https://generativelanguage.googleapis.com/v1beta/models/${MODEL_NAME}:generateContent?key=${API_KEY}`;

/**
 * Converts a local file object into a Base64 string for API transmission.
 * @param {File} file - The file object from the input.
 * @returns {Promise<string>} The Base64 string of the file data.
 */
const fileToBase64 = (file) => {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result.split(',')[1]);
    reader.onerror = error => reject(error);
    reader.readAsDataURL(file);
  });
};

// Define the schema for the structured JSON output from the model
const responseSchema = {
  type: "OBJECT",
  properties: {
    originalText: {
      type: "STRING",
      description: "The full text extracted from the image by OCR."
    },
    corrections: {
      type: "ARRAY",
      description: "A list of spelling errors and suggestions.",
      items: {
        type: "OBJECT",
        properties: {
          errorWord: {
            type: "STRING",
            description: "The misspelled word as it appeared in the original text."
          },
          suggestion: {
            type: "STRING",
            description: "The corrected spelling for the errorWord."
          },
          context: {
            type: "STRING",
            description: "A short snippet (e.g., 5-10 words) of the surrounding text where the error was found."
          }
        }
      }
    }
  },
  propertyOrdering: ["originalText", "corrections"]
};

// Reusable Button Component
const Button = ({
  children,
  onClick,
  disabled = false,
  variant = 'primary',
  size = 'md',
  className = '',
  loading = false,
  icon = null
}) => {
  const baseClasses = "flex items-center justify-center transition-all duration-200 rounded-lg shadow-sm font-medium focus:outline-none focus:ring-2 focus:ring-offset-2";

  const variants = {
    primary: disabled
      ? 'bg-gray-300 text-gray-500 cursor-not-allowed'
      : 'bg-indigo-600 text-white hover:bg-indigo-700 focus:ring-indigo-500 active:bg-indigo-800',
    secondary: disabled
      ? 'bg-gray-100 text-gray-400 cursor-not-allowed'
      : 'bg-white text-gray-700 border border-gray-300 hover:bg-gray-50 focus:ring-indigo-500 active:bg-gray-100',
    danger: disabled
      ? 'bg-gray-300 text-gray-500 cursor-not-allowed'
      : 'bg-red-600 text-white hover:bg-red-700 focus:ring-red-500 active:bg-red-800',
    success: disabled
      ? 'bg-gray-300 text-gray-500 cursor-not-allowed'
      : 'bg-green-600 text-white hover:bg-green-700 focus:ring-green-500 active:bg-green-800'
  };

  const sizes = {
    sm: 'px-3 py-2 text-sm',
    md: 'px-4 py-2 text-base',
    lg: 'px-6 py-3 text-base'
  };

  const loadingClasses = loading ? 'cursor-not-allowed opacity-75' : '';

  return (
    <button
      onClick={onClick}
      disabled={disabled || loading}
      className={`${baseClasses} ${variants[variant]} ${sizes[size]} ${loadingClasses} ${className}`}
    >
      {loading && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
      {icon && !loading && <span className="mr-2">{icon}</span>}
      {children}
    </button>
  );
};

// Loading Spinner Component
const LoadingSpinner = ({ text = "Analyzing Poster..." }) => (
  <div className="flex items-center space-x-2 text-indigo-600">
    <Loader2 className="w-5 h-5 animate-spin" />
    <span className="text-sm font-medium">{text}</span>
  </div>
);

// Error Display Component
const ErrorMessage = ({ message, onDismiss = null }) => (
  <div className={`p-4 bg-red-50 border border-red-200 text-red-700 rounded-lg flex items-start ${onDismiss ? 'justify-between' : ''}`}>
    <div className="flex items-start space-x-2">
      <AlertCircle className="w-5 h-5 mt-0.5 flex-shrink-0" />
      <span className="text-sm">{message}</span>
    </div>
    {onDismiss && (
      <button
        onClick={onDismiss}
        className="text-red-500 hover:text-red-700 transition-colors"
      >
        <X className="w-4 h-4" />
      </button>
    )}
  </div>
);

// Success Message Component
const SuccessMessage = ({ message }) => (
  <div className="p-4 bg-green-50 border border-green-200 text-green-700 rounded-lg flex items-start">
    <CheckCircle className="w-5 h-5 mt-0.5 mr-2 flex-shrink-0" />
    <span className="text-sm">{message}</span>
  </div>
);

const App = () => {
  const [uploadedFile, setUploadedFile] = useState(null);
  const [uploadedImageUrl, setUploadedImageUrl] = useState(null);
  const [analysisResult, setAnalysisResult] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [progress, setProgress] = useState(0);
  const fileInputRef = useRef(null);

  // Clears all state to start a new analysis
  const resetAnalysis = useCallback(() => {
    setUploadedFile(null);
    setUploadedImageUrl(null);
    setAnalysisResult(null);
    setError(null);
    setProgress(0);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  }, []);

  // Handles file selection from the input
  const handleFileChange = (event) => {
    const file = event.target.files[0];
    if (file && file.type.startsWith('image/')) {
      resetAnalysis();
      setUploadedFile(file);
      setUploadedImageUrl(URL.createObjectURL(file));
    } else {
      setError("Please select a valid image file (JPEG, PNG, GIF, WEBP).");
    }
  };

  // The core function to call the Gemini API
  const analyzePoster = useCallback(async () => {
    if (!uploadedFile) {
      setError("Please upload an image first.");
      return;
    }

    setLoading(true);
    setError(null);
    setAnalysisResult(null);
    setProgress(10);

    try {
      // Simulate progress for better UX
      const progressInterval = setInterval(() => {
        setProgress(prev => {
          if (prev >= 90) {
            clearInterval(progressInterval);
            return 90;
          }
          return prev + 10;
        });
      }, 200);

      const base64Data = await fileToBase64(uploadedFile);
      setProgress(50);

      // Refined prompt for accurate spelling detection
      const userPrompt = `Analyze the attached poster image for typographical errors with extreme precision.
                1. Perform high-fidelity Optical Character Recognition (OCR) to extract ALL visible text, regardless of language (e.g., Tamil, English, Hindi, etc.).
                2. Analyze the extracted text for spelling mistakes in ALL detected languages. A spelling mistake includes typos, incorrect word structures, and common compound word errors (e.g., 'dish washer' should be corrected to 'dishwasher').
                3. IMPORTANT: When analyzing proper nouns, especially names of towns, cities, or people (like 'THUCKALAY'), do NOT flag them as errors unless they contain an obvious typo (e.g., 'THUC KALAY' or 'THUCKALAYY'). Respect the spelling of proper nouns as written in the image.
                4. The 'errorWord' must be the exact word(s) as it appeared in the original image, and 'suggestion' must be the single, corrected spelling in the same language.
                5. Provide the response as a JSON object adhering strictly to the provided schema. If no spelling mistakes are found, the 'corrections' array should be empty.`;

      const payload = {
        contents: [{
          role: "user",
          parts: [
            { text: userPrompt },
            {
              inlineData: {
                mimeType: uploadedFile.type,
                data: base64Data
              }
            }
          ]
        }],
        generationConfig: {
          responseMimeType: "application/json",
          responseSchema: responseSchema
        }
      };

      const maxRetries = 3;
      for (let i = 0; i < maxRetries; i++) {
        const response = await fetch(API_URL, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        });

        setProgress(70);

        if (response.ok) {
          const result = await response.json();

          if (result.candidates?.[0]?.content?.parts?.[0]?.text) {
            const jsonString = result.candidates[0].content.parts[0].text;
            const parsedJson = JSON.parse(jsonString);
            setAnalysisResult(parsedJson);
            setProgress(100);
            clearInterval(progressInterval);
            break;
          } else {
            throw new Error("API response was successful but missing expected content structure.");
          }
        } else if (response.status === 429 && i < maxRetries - 1) {
          // Handle rate limiting with exponential backoff
          const delay = Math.pow(2, i) * 1000 + Math.random() * 1000;
          console.warn(`Rate limit hit. Retrying in ${Math.round(delay / 1000)}s...`);
          await new Promise(resolve => setTimeout(resolve, delay));
        } else {
          const errorBody = await response.json();
          throw new Error(errorBody.error.message || `API request failed with status: ${response.status}`);
        }
      }
    } catch (e) {
      console.error("Error during poster analysis:", e);
      setError(`Analysis failed: ${e.message}. Please try again or check the console for details.`);
    } finally {
      setLoading(false);
      setProgress(0);
    }
  }, [uploadedFile]);

  // Component to render the analysis results
  const ResultsDisplay = () => {
    if (!analysisResult) return null;

    const { originalText, corrections } = analysisResult;
    const hasErrors = corrections && corrections.length > 0;

    // Function to highlight misspelled words in the full text
    const highlightText = () => {
      if (!originalText) return <p className="text-gray-500 italic">No text found in the image.</p>;

      let currentText = originalText;

      // Sort corrections by word length descending to prevent partial replacements
      const sortedCorrections = [...corrections].sort((a, b) => b.errorWord.length - a.errorWord.length);

      const errorWords = sortedCorrections.map(c => c.errorWord).join('|');
      const regex = new RegExp(`(${errorWords})`, 'gi');

      if (errorWords.length === 0) return <span className="text-gray-700">{originalText}</span>;

      const parts = currentText.split(regex).filter(p => p);

      return (
        <p className="whitespace-pre-wrap text-gray-800 leading-relaxed font-sans">
          {parts.map((part, index) => {
            const correction = corrections.find(c =>
              c.errorWord.toLowerCase() === part.toLowerCase()
            );
            if (correction) {
              return (
                <span
                  key={index}
                  className="relative inline-block px-0.5 py-0.5 bg-red-100 text-red-800 font-medium border-b-2 border-red-400 cursor-help group rounded"
                  title={`Suggested Fix: ${correction.suggestion}`}
                >
                  {part}
                  <span className="absolute left-1/2 -translate-x-1/2 bottom-full mb-2 px-2 py-1 text-xs text-white bg-red-600 rounded opacity-0 group-hover:opacity-100 transition-opacity duration-200 pointer-events-none whitespace-nowrap shadow-lg z-10">
                    Fix: {correction.suggestion}
                  </span>
                </span>
              );
            }
            return <span key={index}>{part}</span>;
          })}
        </p>
      );
    };

    return (
      <div className="space-y-6">
        <div className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden">
          <div className="bg-gradient-to-r from-indigo-50 to-purple-50 px-6 py-4 border-b border-gray-200">
            <h3 className="text-xl font-semibold text-indigo-800 flex items-center">
              <Lightbulb className="w-5 h-5 mr-2 text-indigo-600" />
              Spelling Corrections
            </h3>
          </div>

          <div className="p-6">
            {hasErrors ? (
              <div className="space-y-4">
                {corrections.map((c, index) => (
                  <div
                    key={index}
                    className="p-4 rounded-lg border-2 border-yellow-100 bg-yellow-50 hover:shadow-sm transition-shadow"
                  >
                    <div className="flex items-center space-x-3 mb-2">
                      <div className="flex items-center space-x-2">
                        <span className="text-xs font-bold text-red-600 bg-red-100 px-2 py-1 rounded-full">
                          INCORRECT
                        </span>
                        <span className="text-lg font-bold text-red-700">{c.errorWord}</span>
                      </div>

                      <ArrowRight className="w-4 h-4 text-gray-400" />

                      <div className="flex items-center space-x-2">
                        <span className="text-xs font-bold text-green-600 bg-green-100 px-2 py-1 rounded-full">
                          CORRECT
                        </span>
                        <span className="text-lg font-bold text-green-700">{c.suggestion}</span>
                      </div>
                    </div>
                    <p className="text-sm text-gray-600 italic mt-2">
                      Context: "{c.context}"
                    </p>
                  </div>
                ))}
              </div>
            ) : (
              <div className="text-center py-8 bg-green-50 rounded-lg border-2 border-dashed border-green-200">
                <CheckCircle className="w-12 h-12 text-green-500 mx-auto mb-3" />
                <h4 className="text-lg font-semibold text-green-800 mb-1">No Spelling Mistakes Detected!</h4>
                <p className="text-gray-600">Your marketing poster looks professionally spelled.</p>
              </div>
            )}
          </div>
        </div>

        <div className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden">
          <div className="bg-gradient-to-r from-blue-50 to-cyan-50 px-6 py-4 border-b border-gray-200">
            <h3 className="text-xl font-semibold text-blue-800 flex items-center">
              <TextSelect className="w-5 h-5 mr-2 text-blue-600" />
              Extracted Text (OCR)
            </h3>
          </div>

          <div className="p-6">
            <div className="bg-gray-50 rounded-lg p-4 border border-gray-200 min-h-[120px]">
              {highlightText()}
            </div>
          </div>
        </div>
      </div>
    );
  };

  // Progress bar component
  const ProgressBar = () => {
    if (!loading || progress === 0) return null;

    return (
      <div className="mb-4">
        <div className="flex justify-between text-sm text-gray-600 mb-1">
          <span>Processing...</span>
          <span>{progress}%</span>
        </div>
        <div className="w-full bg-gray-200 rounded-full h-2">
          <div
            className="bg-indigo-600 h-2 rounded-full transition-all duration-300 ease-out"
            style={{ width: `${progress}%` }}
          ></div>
        </div>
      </div>
    );
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-gray-50 via-blue-50 to-indigo-50 p-4 sm:p-6 lg:p-8 font-sans antialiased">
      <header className="text-center mb-12 max-w-4xl mx-auto">
        <div className="inline-flex items-center justify-center w-16 h-16 bg-gradient-to-r from-indigo-600 to-purple-600 rounded-2xl mb-4 shadow-lg">
          <Lightbulb className="w-8 h-8 text-white" />
        </div>
        <h1 className="text-3xl sm:text-4xl lg:text-5xl font-bold text-gray-900 mb-3 leading-tight">
          Spellora
        </h1>
        <p className="text-lg sm:text-xl text-gray-600 max-w-2xl mx-auto">
          AI-Powered Spelling Error Detection for Marketing Materials
        </p>
        <div className="mt-3">
          <a href='https://zabinayath.space' target="_blank" rel="noopener noreferrer" className="inline-flex items-center px-3 py-1 rounded-full text-sm font-medium bg-indigo-100 text-indigo-800">
            Powered by ilah Technologies
          </a>
        </div>
      </header>

      <div className="max-w-6xl mx-auto">
        {/* File Upload and Actions */}
        <div className="bg-white rounded-2xl shadow-xl border border-gray-200 overflow-hidden mb-8">
          <div className="bg-gradient-to-r from-indigo-600 to-purple-600 px-6 py-4">
            <h2 className="text-xl font-semibold text-white">Upload Your Poster</h2>
            <p className="text-indigo-100 text-sm mt-1">Supports JPEG, PNG, GIF, and WEBP formats</p>
          </div>

          <div className="p-6">
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
              <div className="lg:col-span-2">
                <label htmlFor="file-upload" className="block cursor-pointer group">
                  <div className={`
                    flex flex-col items-center justify-center p-8 border-2 border-dashed rounded-xl transition-all duration-200
                    ${uploadedFile
                      ? 'border-indigo-400 bg-indigo-50'
                      : 'border-gray-300 hover:border-indigo-500 hover:bg-indigo-50 bg-white group-hover:shadow-md'
                    }
                  `}>
                    <FileImage className="w-12 h-12 text-indigo-500 mb-3" />
                    <p className="text-lg font-medium text-gray-700 mb-1">
                      {uploadedFile ? uploadedFile.name : 'Click to upload or drag & drop'}
                    </p>
                    <p className="text-sm text-gray-500">
                      Maximum file size: 4MB (for best performance)
                    </p>
                  </div>
                  <input
                    id="file-upload"
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={handleFileChange}
                  />
                </label>
              </div>

              <div className="lg:col-span-1 flex flex-col space-y-3">
                <Button
                  onClick={analyzePoster}
                  disabled={!uploadedFile || loading}
                  loading={loading}
                  size="lg"
                  className="w-full"
                >
                  <TextSelect className="w-5 h-5 mr-2" />
                  Analyze Poster
                </Button>

                {uploadedFile && (
                  <Button
                    onClick={resetAnalysis}
                    variant="secondary"
                    size="lg"
                    className="w-full"
                  >
                    <RotateCcw className="w-5 h-5 mr-2" />
                    Clear & Reset
                  </Button>
                )}
              </div>
            </div>

            <ProgressBar />

            {error && (
              <div className="mt-4">
                <ErrorMessage
                  message={error}
                  onDismiss={() => setError(null)}
                />
              </div>
            )}
          </div>
        </div>

        {/* Image Preview and Analysis Results */}
        {uploadedImageUrl && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
            {/* Image Preview */}
            <div className="bg-white rounded-2xl shadow-xl border border-gray-200 overflow-hidden">
              <div className="bg-gradient-to-r from-gray-50 to-gray-100 px-6 py-4 border-b border-gray-200">
                <h2 className="text-xl font-semibold text-gray-800 flex items-center">
                  <Eye className="w-5 h-5 mr-2 text-gray-600" />
                  Image Preview
                </h2>
              </div>

              <div className="p-6">
                <div className="aspect-video bg-gray-100 rounded-xl border border-gray-200 overflow-hidden flex items-center justify-center">
                  <img
                    src={uploadedImageUrl}
                    alt="Poster Preview"
                    className="w-full h-full object-contain max-h-96"
                    onError={(e) => {
                      e.target.onerror = null;
                      e.target.src = "https://placehold.co/400x300/e0e7ff/6366f1?text=Image+Load+Failed";
                    }}
                  />
                </div>

                <div className="mt-4 flex items-center justify-between text-sm text-gray-600">
                  <span>File: {uploadedFile?.name}</span>
                  <span>Size: {(uploadedFile?.size / 1024 / 1024).toFixed(2)} MB</span>
                </div>
              </div>
            </div>

            {/* Analysis Results */}
            <div>
              {analysisResult && (
                <ResultsDisplay />
              )}

              {loading && !analysisResult && (
                <div className="bg-white rounded-2xl shadow-xl border border-gray-200 overflow-hidden h-full flex items-center justify-center">
                  <div className="text-center p-8">
                    <LoadingSpinner text="Analyzing your poster for spelling errors..." />
                    <p className="text-gray-500 text-sm mt-2">
                      This may take a few moments. Please wait.
                    </p>
                  </div>
                </div>
              )}

              {!loading && !analysisResult && (
                <div className="bg-white rounded-2xl shadow-xl border border-gray-200 overflow-hidden h-full flex items-center justify-center">
                  <div className="text-center p-8">
                    <Lightbulb className="w-12 h-12 text-indigo-400 mx-auto mb-4" />
                    <h3 className="text-lg font-semibold text-gray-800 mb-2">Ready to Analyze</h3>
                    <p className="text-gray-500">
                      Upload your image and click 'Analyze Poster' to detect spelling errors.
                    </p>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Features Section */}
        {!uploadedFile && (
          <div className="mt-16 max-w-4xl mx-auto">
            <h2 className="text-2xl font-bold text-gray-900 text-center mb-8">How It Works</h2>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-200 text-center">
                <div className="w-12 h-12 bg-indigo-100 rounded-full flex items-center justify-center mx-auto mb-4">
                  <Upload className="w-6 h-6 text-indigo-600" />
                </div>
                <h3 className="font-semibold text-gray-800 mb-2">Upload Image</h3>
                <p className="text-gray-600 text-sm">Upload your marketing poster image in any common format</p>
              </div>
              <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-200 text-center">
                <div className="w-12 h-12 bg-purple-100 rounded-full flex items-center justify-center mx-auto mb-4">
                  <TextSelect className="w-6 h-6 text-purple-600" />
                </div>
                <h3 className="font-semibold text-gray-800 mb-2">AI Analysis</h3>
                <p className="text-gray-600 text-sm">Our AI performs OCR and detects spelling errors</p>
              </div>
              <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-200 text-center">
                <div className="w-12 h-12 bg-green-100 rounded-full flex items-center justify-center mx-auto mb-4">
                  <CheckCircle className="w-6 h-6 text-green-600" />
                </div>
                <h3 className="font-semibold text-gray-800 mb-2">Get Results</h3>
                <p className="text-gray-600 text-sm">Receive detailed corrections and highlighted text</p>
              </div>
            </div>
          </div>
        )}
      </div>

      <footer className="text-center mt-16 text-gray-500 text-sm">
        <p>© 2025 Spellora - AI-Powered Text Analysis Tool</p>
      </footer>
    </div>
  );
};

export default App;