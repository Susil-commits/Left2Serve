package controllers

import (
	"bytes"
	"crypto/sha1"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"io"
	"mime/multipart"
	"net/http"
	"os"
	"path/filepath"
	"strconv"
	"strings"
	"time"

	"github.com/gin-gonic/gin"
	"left2serve/backend/config"
	"left2serve/backend/models"
	"left2serve/backend/services"
	"left2serve/backend/utils"
)

type ListingController struct {
	cfg *config.Config
}

var GlobalListingController *ListingController

func InitListingController(cfg *config.Config) {
	GlobalListingController = &ListingController{cfg: cfg}
}

func (ctl *ListingController) GetAll(c *gin.Context) {
	page, _ := strconv.Atoi(c.DefaultQuery("page", "1"))
	limit, _ := strconv.Atoi(c.DefaultQuery("limit", "12"))

	var latPtr, lngPtr, distPtr *float64
	if latStr := c.Query("lat"); latStr != "" {
		if lat, err := strconv.ParseFloat(latStr, 64); err == nil {
			latPtr = &lat
		}
	}
	if lngStr := c.Query("lng"); lngStr != "" {
		if lng, err := strconv.ParseFloat(lngStr, 64); err == nil {
			lngPtr = &lng
		}
	}
	if distStr := c.Query("distance"); distStr != "" {
		if dist, err := strconv.ParseFloat(distStr, 64); err == nil {
			distPtr = &dist
		}
	}

	opts := &models.ListingQueryOptions{
		Category: c.Query("category"),
		Status:   c.Query("status"),
		Search:   c.Query("search"),
		Sort:     c.Query("sort"),
		Dietary:  c.Query("dietary"),
		Cursor:   c.Query("cursor"),
		Page:     page,
		Limit:    limit,
		Lat:      latPtr,
		Lng:      lngPtr,
		Distance: distPtr,
	}

	result, err := services.GlobalListingService.GetAllListings(c.Request.Context(), opts)
	if err != nil {
		utils.RespondWithError(c, err)
		return
	}

	c.Header("Cache-Control", "public, s-maxage=15, stale-while-revalidate=30")
	c.JSON(http.StatusOK, result)
}

func (ctl *ListingController) GetOne(c *gin.Context) {
	id, err := strconv.Atoi(c.Param("id"))
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid listing ID"})
		return
	}

	var currentUser *models.User
	if uid, exists := c.Get("userID"); exists {
		currentUser = &models.User{
			ID:   uid.(int),
			Role: c.GetString("userRole"),
		}
	}

	listing, err := services.GlobalListingService.GetOne(c.Request.Context(), id, currentUser)
	if err != nil {
		utils.RespondWithError(c, err)
		return
	}
	if listing == nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "Listing not found"})
		return
	}

	c.JSON(http.StatusOK, listing)
}

func (ctl *ListingController) Create(c *gin.Context) {
	userID := c.GetInt("userID")

	var req models.CreateListingRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	if req.ExpiryDate.Before(time.Now()) {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Expiry date must be in the future"})
		return
	}

	listing, err := services.GlobalListingService.CreateListing(c.Request.Context(), userID, &req)
	if err != nil {
		utils.RespondWithError(c, err)
		return
	}

	c.JSON(http.StatusCreated, listing)
}

func (ctl *ListingController) Update(c *gin.Context) {
	id, err := strconv.Atoi(c.Param("id"))
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid listing ID"})
		return
	}
	userID := c.GetInt("userID")

	var req models.UpdateListingRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	listing, err := services.GlobalListingService.UpdateListing(c.Request.Context(), id, userID, &req)
	if err != nil {
		utils.RespondWithError(c, err)
		return
	}

	c.JSON(http.StatusOK, listing)
}

func (ctl *ListingController) Delete(c *gin.Context) {
	id, err := strconv.Atoi(c.Param("id"))
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid listing ID"})
		return
	}
	userID := c.GetInt("userID")

	if err := services.GlobalListingService.DeleteListing(c.Request.Context(), id, userID); err != nil {
		utils.RespondWithError(c, err)
		return
	}

	c.JSON(http.StatusOK, gin.H{"message": "Listing deleted"})
}

func (ctl *ListingController) Close(c *gin.Context) {
	id, err := strconv.Atoi(c.Param("id"))
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid listing ID"})
		return
	}
	userID := c.GetInt("userID")

	if err := services.GlobalListingService.CloseListing(c.Request.Context(), id, userID); err != nil {
		utils.RespondWithError(c, err)
		return
	}

	c.JSON(http.StatusOK, gin.H{"message": "Listing marked as donated"})
}

func (ctl *ListingController) GetMine(c *gin.Context) {
	userID := c.GetInt("userID")
	listings, err := services.GlobalListingService.GetMine(c.Request.Context(), userID)
	if err != nil {
		utils.RespondWithError(c, err)
		return
	}
	c.JSON(http.StatusOK, listings)
}

func (ctl *ListingController) GetTemplates(c *gin.Context) {
	userID := c.GetInt("userID")
	templates, err := services.GlobalListingService.GetTemplates(c.Request.Context(), userID)
	if err != nil {
		utils.RespondWithError(c, err)
		return
	}
	c.JSON(http.StatusOK, templates)
}

func (ctl *ListingController) GetStats(c *gin.Context) {
	stats, err := services.GlobalListingService.GetStats(c.Request.Context())
	if err != nil {
		utils.RespondWithError(c, err)
		return
	}
	c.Header("Cache-Control", "public, s-maxage=30, stale-while-revalidate=60")
	c.JSON(http.StatusOK, stats)
}

func (ctl *ListingController) GetImpact(c *gin.Context) {
	impact, err := services.GlobalListingService.GetImpactStats(c.Request.Context())
	if err != nil {
		utils.RespondWithError(c, err)
		return
	}
	c.Header("Cache-Control", "public, s-maxage=30, stale-while-revalidate=60")
	c.JSON(http.StatusOK, impact)
}

func (ctl *ListingController) GetAnalyticsMe(c *gin.Context) {
	userID := c.GetInt("userID")
	analytics, err := services.GlobalListingService.GetAnalyticsMe(c.Request.Context(), userID)
	if err != nil {
		utils.RespondWithError(c, err)
		return
	}
	c.JSON(http.StatusOK, analytics)
}

func (ctl *ListingController) uploadToCloudinary(fileHeader *multipart.FileHeader) (string, error) {
	f, err := fileHeader.Open()
	if err != nil {
		return "", err
	}
	defer f.Close()

	timestamp := strconv.FormatInt(time.Now().Unix(), 10)
	folder := "left2serve"
	toSign := fmt.Sprintf("folder=%s&timestamp=%s%s", folder, timestamp, ctl.cfg.CloudinaryAPISecret)
	sum := sha1.Sum([]byte(toSign))
	sig := hex.EncodeToString(sum[:])

	var body bytes.Buffer
	writer := multipart.NewWriter(&body)
	_ = writer.WriteField("api_key", ctl.cfg.CloudinaryAPIKey)
	_ = writer.WriteField("timestamp", timestamp)
	_ = writer.WriteField("folder", folder)
	_ = writer.WriteField("signature", sig)

	part, err := writer.CreateFormFile("file", fileHeader.Filename)
	if err != nil {
		return "", err
	}
	if _, err := io.Copy(part, f); err != nil {
		return "", err
	}
	_ = writer.Close()

	uploadURL := fmt.Sprintf("https://api.cloudinary.com/v1_1/%s/image/upload", ctl.cfg.CloudinaryCloudName)
	req, err := http.NewRequest(http.MethodPost, uploadURL, &body)
	if err != nil {
		return "", err
	}
	req.Header.Set("Content-Type", writer.FormDataContentType())

	client := &http.Client{Timeout: 20 * time.Second}
	resp, err := client.Do(req)
	if err != nil {
		return "", err
	}
	defer resp.Body.Close()

	var result struct {
		SecureURL string `json:"secure_url"`
		Error     *struct {
			Message string `json:"message"`
		} `json:"error"`
	}
	if err := json.NewDecoder(resp.Body).Decode(&result); err != nil {
		return "", err
	}
	if resp.StatusCode >= 400 || result.SecureURL == "" {
		msg := "cloudinary upload failed"
		if result.Error != nil && result.Error.Message != "" {
			msg = result.Error.Message
		}
		return "", fmt.Errorf("%s", msg)
	}
	return result.SecureURL, nil
}

func isValidUploadedImage(fileHeader *multipart.FileHeader) bool {
	if fileHeader.Size <= 0 || fileHeader.Size > 8<<20 {
		return false
	}
	f, err := fileHeader.Open()
	if err != nil {
		return false
	}
	defer f.Close()

	buf := make([]byte, 512)
	n, err := f.Read(buf)
	if err != nil && err != io.EOF {
		return false
	}
	mimeType := http.DetectContentType(buf[:n])
	return mimeType == "image/jpeg" || mimeType == "image/png" || mimeType == "image/webp"
}

func (ctl *ListingController) Upload(c *gin.Context) {
	c.Request.Body = http.MaxBytesReader(c.Writer, c.Request.Body, 25<<20)
	form, err := c.MultipartForm()
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Failed to parse form or payload exceeds 25MB"})
		return
	}

	files := form.File["images"]
	if len(files) == 0 {
		c.JSON(http.StatusOK, gin.H{"urls": []string{}})
		return
	}

	useCloudinary := ctl.cfg != nil &&
		ctl.cfg.CloudinaryCloudName != "" &&
		ctl.cfg.CloudinaryAPIKey != "" &&
		ctl.cfg.CloudinaryAPISecret != ""

	urls := make([]string, 0, len(files))
	uploadsDir := filepath.Join("uploads", "left2serve")
	if !useCloudinary {
		_ = os.MkdirAll(uploadsDir, 0755)
	}

	scheme := "http"
	if c.Request.TLS != nil || c.GetHeader("X-Forwarded-Proto") == "https" {
		scheme = "https"
	}
	host := c.Request.Host

	for _, file := range files {
		ext := strings.ToLower(filepath.Ext(file.Filename))
		if ext != ".jpg" && ext != ".jpeg" && ext != ".png" && ext != ".webp" {
			continue
		}
		if !isValidUploadedImage(file) {
			continue
		}

		if useCloudinary {
			if secureURL, err := ctl.uploadToCloudinary(file); err == nil {
				urls = append(urls, secureURL)
				continue
			}
		}

		_ = os.MkdirAll(uploadsDir, 0755)
		filename := fmt.Sprintf("%d-%d%s", time.Now().UnixNano(), os.Getpid(), ext)
		dst := filepath.Join(uploadsDir, filename)

		if err := c.SaveUploadedFile(file, dst); err == nil {
			urls = append(urls, fmt.Sprintf("%s://%s/uploads/left2serve/%s", scheme, host, filename))
		}
	}

	c.JSON(http.StatusOK, gin.H{"urls": urls})
}

func (ctl *ListingController) AnalyzeImage(c *gin.Context) {
	var req models.AnalyzeImageRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "imageUrl is required"})
		return
	}

	res, err := services.GlobalAIService.AnalyzeFoodImage(c.Request.Context(), req.ImageURL)
	if err != nil {
		utils.RespondWithError(c, err)
		return
	}

	c.JSON(http.StatusOK, res)
}
