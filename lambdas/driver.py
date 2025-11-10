import boto3
import time
import os
import urllib.request

bucket_name = os.environ.get("BUCKET_NAME")
plotting_api_url = os.environ.get("PLOTTING_API_URL")
s3 = boto3.client("s3")

def lambda_handler(event, context):
    try:
        # Step 1: Create assignment1.txt
        s3.put_object(Bucket=bucket_name, Key="assignment1.txt", Body="Empty Assignment 1")
        print("Created assignment1.txt")
        time.sleep(5)

        # Step 4: Create assignment2.txt
        s3.put_object(Bucket=bucket_name, Key="assignment2.txt", Body="Empty Assignment 2222222222")
        print("Created assignment2.txt")
        time.sleep(30)

        # Step 4: Create assignment3.txt
        s3.put_object(Bucket=bucket_name, Key="assignment3.txt", Body="33")
        print("Created assignment3.txt")
        time.sleep(20)

        # Step 5: Call plotting API
        with urllib.request.urlopen(plotting_api_url) as response:
            result = response.read().decode()
            print("Plotting lambda called successfully:", result)

        return {
            "statusCode": 200,
            "body": "Driver executed successfully"
        }

    except Exception as e:
        print("Error:", str(e))
        return {
            "statusCode": 500,
            "body": "Driver failed: " + str(e)
        }