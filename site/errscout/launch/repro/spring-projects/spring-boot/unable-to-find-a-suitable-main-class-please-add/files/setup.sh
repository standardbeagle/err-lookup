# Lays the files out as a parent with one module, app/, and downloads what Maven needs into .m2 in this folder.
set -e
mkdir -p .mvn app/src/main/java/com/example app/src/main/resources
cp parent-pom.xml pom.xml
cp app-pom.xml app/pom.xml
cp App.java app/src/main/java/com/example/
printf 'spring.main.banner-mode=off\nlogging.level.root=warn\n' > app/src/main/resources/application.properties # so that only our own line is printed
echo "-Duser.home=$PWD" > .mvn/jvm.config
echo "-Dmaven.repo.local=$PWD/.m2/repository" > .mvn/maven.config
mvn -q -pl app spring-boot:run
sh cases.sh
rm -r cases app/target
echo '-o' >> .mvn/maven.config
